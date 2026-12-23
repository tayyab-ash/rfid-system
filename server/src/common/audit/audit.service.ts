import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { getRequestContext, noteChange } from '../request-context';

export type AuditEntry = {
  /** Dotted name such as "auth.signed_in" or "card.printed". */
  action: string;
  entityType?: string;
  entityId?: string;
  before?: unknown;
  after?: unknown;
  /** Defaults to the signed-in user of the current request. */
  actorId?: string;
};

const SECRET_KEY = /password|secret|token|hash|otp/i;
const MASKED_KEY = /^(nationalId|cnic)$/i;

/** Drops secrets and masks national IDs at any depth. */
export function redact(value: unknown): unknown {
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(redact);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => {
      if (SECRET_KEY.test(key)) return [key, '[redacted]'];
      if (MASKED_KEY.test(key) && typeof item === 'string') {
        return [key, `***${item.slice(-4)}`];
      }
      return [key, redact(item)];
    }),
  );
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  /** Pass the transaction client so the entry commits with the change it records. */
  async record(
    entry: AuditEntry,
    db: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    const context = getRequestContext();
    if (entry.entityType) noteChange(entry.entityType);
    const toJson = (value: unknown): Prisma.InputJsonValue | undefined =>
      value === undefined
        ? undefined
        : (redact(value) as Prisma.InputJsonValue);
    await db.auditLog.create({
      data: {
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        before: toJson(entry.before),
        after: toJson(entry.after),
        actorId: entry.actorId ?? context?.userId,
        byCardholder: context?.isCardholder ?? false,
        requestId: context?.requestId,
        ipAddress: context?.ipAddress,
        userAgent: context?.userAgent,
      },
    });
  }
}
