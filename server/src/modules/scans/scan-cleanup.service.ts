import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { AuditService } from '../../common/audit/audit.service';
import { PrismaService } from '../../prisma/prisma.service';
import { DAY_MS } from '../auth/auth-tokens';
import { SettingsService } from '../settings/settings.service';

/** Scans from before this moment are deleted, or will be soon. */
export function keptScansFrom(months: number, now = new Date()): Date {
  const from = new Date(now);
  from.setUTCMonth(from.getUTCMonth() - months);
  return from;
}

/** Deletes scans that are older than the gate settings allow, once a day. */
@Injectable()
export class ScanCleanupService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ScanCleanupService.name);
  private timer: NodeJS.Timeout;

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly audit: AuditService,
  ) {}

  onModuleInit(): void {
    const run = (): void => {
      this.removeOld().catch((error: unknown) =>
        this.logger.error({ err: error }, 'Removing old scans failed'),
      );
    };
    this.timer = setInterval(run, DAY_MS);
    this.timer.unref();
    // Also now, because a server that restarts often never reaches the timer
    run();
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  /** Returns how many were deleted. */
  async removeOld(): Promise<number> {
    const { keepScansMonths } = await this.settings.getGate();
    if (!keepScansMonths) return 0;
    const before = keptScansFrom(keepScansMonths);
    const { count } = await this.prisma.scan.deleteMany({
      where: { createdAt: { lt: before } },
    });
    if (count > 0) {
      await this.audit.record({
        action: 'scan.old_deleted',
        entityType: 'scan',
        after: { count, before },
      });
    }
    return count;
  }
}
