import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import z from 'zod';
import type { Prisma } from '../../../generated/prisma/client';
import { AuditService } from '../../common/audit/audit.service';
import { toSafeWebp } from '../../common/storage/images';
import { StorageService } from '../../common/storage/storage.service';
import { PrismaService } from '../../prisma/prisma.service';
import type { BrandingDto, SaveBrandingDto } from './dto/branding.dto';
import type { GateSettingsDto } from './dto/gate-settings.dto';
import type { PaymentSettingsDto } from './dto/payment-settings.dto';

type Section<T> = { key: string; schema: z.ZodType<T> };

// Defaults apply to anything not saved yet, so new settings need no migration

const BRANDING: Section<BrandingDto> = {
  key: 'branding',
  schema: z.object({
    name: z.string().default('RFID System'),
    color: z.string().default('#0e6b5c'),
    logoVersion: z.string().nullable().default(null),
  }),
};

const PAYMENTS: Section<PaymentSettingsDto> = {
  key: 'payments',
  schema: z.object({
    currency: z.string().default('Rs.'),
    bankName: z.string().default(''),
    accountTitle: z.string().default(''),
    accountNumber: z.string().default(''),
    iban: z.string().default(''),
    voucherDesignId: z.string().nullable().default(null),
  }),
};

const GATE: Section<GateSettingsDto> = {
  key: 'gate',
  schema: z.object({
    allowExpired: z.boolean().default(false),
    allowUndelivered: z.boolean().default(false),
    keepScansMonths: z.number().nullable().default(null),
    leaveAfterHours: z.number().nullable().default(24),
  }),
};

const LOGO_MAX_SIZE = 512;

const logoKey = (version: string): string => `branding/logo-${version}.webp`;

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
  ) {}

  getBranding(): Promise<BrandingDto> {
    return this.read(this.prisma, BRANDING);
  }

  saveBranding({ name, color }: SaveBrandingDto): Promise<BrandingDto> {
    return this.changeBranding({ name, color });
  }

  async setLogo(image: Buffer): Promise<BrandingDto> {
    const logoVersion = randomUUID();
    await this.storage.write(
      logoKey(logoVersion),
      await toSafeWebp(image, LOGO_MAX_SIZE),
    );
    return this.changeBranding({ logoVersion });
  }

  removeLogo(): Promise<BrandingDto> {
    return this.changeBranding({ logoVersion: null });
  }

  /** Null when there is no logo. */
  async readLogo(): Promise<Buffer | null> {
    const { logoVersion } = await this.getBranding();
    return logoVersion ? this.storage.read(logoKey(logoVersion)) : null;
  }

  async getPayments(): Promise<PaymentSettingsDto> {
    return this.read(this.prisma, PAYMENTS);
  }

  async savePayments(dto: PaymentSettingsDto): Promise<PaymentSettingsDto> {
    return (await this.change(PAYMENTS, dto)).after;
  }

  getGate(): Promise<GateSettingsDto> {
    return this.read(this.prisma, GATE);
  }

  async saveGate(dto: GateSettingsDto): Promise<GateSettingsDto> {
    return (await this.change(GATE, dto)).after;
  }

  private async changeBranding(
    changes: Partial<BrandingDto>,
  ): Promise<BrandingDto> {
    const { before, after } = await this.change(BRANDING, changes);
    if (before.logoVersion && before.logoVersion !== after.logoVersion) {
      await this.storage.remove(logoKey(before.logoVersion));
    }
    return after;
  }

  private async read<T>(
    db: Prisma.TransactionClient,
    section: Section<T>,
  ): Promise<T> {
    const row = await db.setting.findUnique({ where: { key: section.key } });
    return section.schema.parse(row?.value ?? {});
  }

  private change<T extends object>(
    section: Section<T>,
    changes: Partial<T>,
  ): Promise<{ before: T; after: T }> {
    const { key } = section;
    return this.prisma.$transaction(async (tx) => {
      // Serializes changes, so two admins saving together both take effect
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('settings'))`;
      const before = await this.read(tx, section);
      const after = { ...before, ...changes };
      const value = after as Prisma.InputJsonObject;
      await tx.setting.upsert({
        where: { key },
        create: { key, value },
        update: { value },
      });
      await this.audit.record(
        {
          action: `settings.${key}_updated`,
          entityType: 'setting',
          entityId: key,
          before,
          after,
        },
        tx,
      );
      return { before, after };
    });
  }
}
