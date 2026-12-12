import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import z from 'zod';
import type { Prisma } from '../../../generated/prisma/client';
import { AuditService } from '../../common/audit/audit.service';
import { AppException } from '../../common/errors/app.exception';
import { toSafeWebp } from '../../common/storage/images';
import { StorageService } from '../../common/storage/storage.service';
import { PrismaService } from '../../prisma/prisma.service';
import type { BrandingDto, SaveBrandingDto } from './dto/branding.dto';

/** Defaults apply to anything not saved yet, so new settings need no migration. */
const brandingSchema = z.object({
  name: z.string().default('RFID System'),
  color: z.string().default('#0d6b84'),
  logoVersion: z.string().nullable().default(null),
});
const BRANDING_KEY = 'branding';
const LOGO_MAX_SIZE = 512;

const logoKey = (version: string): string => `branding/logo-${version}.webp`;

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
  ) {}

  async getBranding(
    db: Prisma.TransactionClient = this.prisma,
  ): Promise<BrandingDto> {
    const row = await db.setting.findUnique({ where: { key: BRANDING_KEY } });
    return brandingSchema.parse(row?.value ?? {});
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

  async readLogo(): Promise<Buffer> {
    const { logoVersion } = await this.getBranding();
    const logo = logoVersion && (await this.storage.read(logoKey(logoVersion)));
    if (!logo) throw new AppException('NOT_FOUND');
    return logo;
  }

  private async changeBranding(
    changes: Partial<BrandingDto>,
  ): Promise<BrandingDto> {
    const { before, after } = await this.prisma.$transaction(async (tx) => {
      // Serializes changes, so two admins saving together both take effect
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('settings'))`;
      const before = await this.getBranding(tx);
      const after = { ...before, ...changes };
      await tx.setting.upsert({
        where: { key: BRANDING_KEY },
        create: { key: BRANDING_KEY, value: after },
        update: { value: after },
      });
      await this.audit.record(
        {
          action: 'settings.branding_updated',
          entityType: 'setting',
          entityId: BRANDING_KEY,
          before,
          after,
        },
        tx,
      );
      return { before, after };
    });
    if (before.logoVersion && before.logoVersion !== after.logoVersion) {
      await this.storage.remove(logoKey(before.logoVersion));
    }
    return after;
  }
}
