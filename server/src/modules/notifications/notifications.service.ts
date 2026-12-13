import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/client';
import { EVERYONE, Permission } from '../../common/permissions';
import { getRequestContext, noteChange } from '../../common/request-context';
import { PrismaService } from '../../prisma/prisma.service';
import { DAY_MS } from '../auth/auth-tokens';
import type {
  MarkReadDto,
  NotificationKindName,
  NotificationListDto,
} from './dto/notification.dto';

const LIST_LENGTH = 30;
const KEEP_DAYS = 90;

export type News = {
  kind: NotificationKindName;
  subject: string;
  detail?: string;
  /** What to open. */
  entityId: string;
  /** Defaults to the kind: all unread ones of a kind become one. */
  groupKey?: string;
  /** For work that went on in the background after someone started it. */
  alsoToActor?: boolean;
};

/**
 * Pass the transaction of the change, so nobody is told about something that
 * did not happen. People are not notified of what they did themselves.
 */
@Injectable()
export class NotificationsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificationsService.name);
  private cleanup: NodeJS.Timeout;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit(): void {
    this.cleanup = setInterval(() => void this.removeOld(), DAY_MS);
    this.cleanup.unref();
    void this.removeOld();
  }

  onModuleDestroy(): void {
    clearInterval(this.cleanup);
  }

  async list(userId: string): Promise<NotificationListDto> {
    const [rows, unread] = await Promise.all([
      this.prisma.notification.findMany({
        where: { userId },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        take: LIST_LENGTH,
      }),
      this.prisma.notification.count({ where: { userId, readAt: null } }),
    ]);
    return {
      items: rows.map((row) => ({
        id: row.id,
        kind: row.kind,
        count: row.count,
        subject: row.subject,
        detail: row.detail,
        entityId: row.entityId,
        isRead: row.readAt !== null,
        createdAt: row.createdAt,
      })),
      unread,
    };
  }

  async markRead(userId: string, { ids }: MarkReadDto): Promise<void> {
    await this.prisma.notification.updateMany({
      where: { userId, readAt: null, id: ids && { in: ids } },
      data: { readAt: new Date() },
    });
    noteChange('notification');
  }

  /** Tells one user, such as the one who asked for a card. */
  async notifyUser(
    db: Prisma.TransactionClient,
    userId: string | null,
    news: News,
  ): Promise<void> {
    if (userId) await this.save(db, [userId], news);
  }

  /** Tells everyone who has this permission for people of this type. */
  async notifyHolders(
    db: Prisma.TransactionClient,
    {
      permission,
      personTypeId,
    }: { permission: Permission; personTypeId: string },
    news: News,
  ): Promise<void> {
    const users = await db.user.findMany({
      where: {
        isActive: true,
        // Invited people who never came in would only collect old news
        passwordHash: { not: null },
        roles: {
          some: {
            role: {
              OR: [
                { isSuper: true },
                {
                  permissions: {
                    some: {
                      permission,
                      scope: { in: [EVERYONE, personTypeId] },
                    },
                  },
                },
              ],
            },
          },
        },
      },
      select: { id: true },
    });
    await this.save(
      db,
      users.map(({ id }) => id),
      news,
    );
  }

  /** Adds to the unread notification of the same group, or makes a new one. */
  private async save(
    db: Prisma.TransactionClient,
    userIds: string[],
    { kind, subject, detail, entityId, groupKey = kind, alsoToActor }: News,
  ): Promise<void> {
    const actorId = getRequestContext()?.userId;
    const recipients = userIds.filter((id) => alsoToActor || id !== actorId);
    if (recipients.length === 0) return;
    // Sorted, so two of these at once cannot block each other
    await db.$executeRaw`
      INSERT INTO notifications
        (id, user_id, kind, group_key, subject, detail, entity_id)
      SELECT gen_random_uuid(), user_id, ${kind}::"NotificationKind",
        ${groupKey}, ${subject}, ${detail ?? null}, ${entityId}::uuid
      FROM unnest(${recipients}::uuid[]) AS user_id
      ORDER BY user_id
      ON CONFLICT (user_id, group_key) WHERE read_at IS NULL
      DO UPDATE SET
        count = notifications.count + 1,
        subject = excluded.subject,
        detail = excluded.detail,
        entity_id = excluded.entity_id,
        created_at = now()`;
    noteChange('notification');
  }

  private async removeOld(): Promise<void> {
    try {
      await this.prisma.notification.deleteMany({
        where: {
          createdAt: { lt: new Date(Date.now() - KEEP_DAYS * DAY_MS) },
        },
      });
    } catch (error) {
      this.logger.error({ err: error }, 'Removing old notifications failed');
    }
  }
}
