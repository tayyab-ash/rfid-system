import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Prisma } from '../../../generated/prisma/client';
import { AuditService } from '../../common/audit/audit.service';
import { assertCan, permittedTypes } from '../../common/auth-user';
import type { AuthUser } from '../../common/auth-user';
import { AppException } from '../../common/errors/app.exception';
import { photoRefusedEmail } from '../../common/mail/emails';
import { MailService } from '../../common/mail/mail.service';
import { matchesText, toSkipTake } from '../../common/pagination';
import type { SearchQueryDto } from '../../common/pagination';
import { toSafeWebp } from '../../common/storage/images';
import { StorageService } from '../../common/storage/storage.service';
import { ENV } from '../../config/env.config';
import { PrismaService } from '../../prisma/prisma.service';
import { PERSON_SELECT, toPersonDto } from '../cards/card-mapping';
import { NotificationsService } from '../notifications/notifications.service';
import { SettingsService } from '../settings/settings.service';
import type {
  PhotoSubmissionPageDto,
  RefusePhotoDto,
} from './dto/photo-submission.dto';
import { PHOTO_MAX_SIZE, photoKey } from './people.service';

/**
 * Photos sent in by cardholders. Each person has at most one waiting. Its
 * file lies beside their current photo, so approving only changes which of
 * the two is used.
 */
@Injectable()
export class PhotoSubmissionsService {
  private readonly logger = new Logger(PhotoSubmissionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly mail: MailService,
    private readonly settings: SettingsService,
  ) {}

  async list(
    actor: AuthUser,
    query: SearchQueryDto,
  ): Promise<PhotoSubmissionPageDto> {
    const types = permittedTypes(actor, 'person.manage');
    const words = (query.q ?? '').split(/\s+/).filter(Boolean);
    const where: Prisma.PhotoSubmissionWhereInput = {
      version: { not: null },
      person: {
        ...(types !== 'all' && { typeId: { in: types } }),
        AND: words.map((word) => matchesText(word, ['fullName', 'identifier'])),
      },
    };
    const [rows, total] = await Promise.all([
      this.prisma.photoSubmission.findMany({
        where,
        include: {
          person: {
            select: { ...PERSON_SELECT, type: { select: { name: true } } },
          },
        },
        orderBy: [{ createdAt: query.order }, { personId: 'asc' }],
        ...toSkipTake(query),
      }),
      this.prisma.photoSubmission.count({ where }),
    ]);
    return {
      items: rows.map(({ person: { type, ...person }, ...row }) => ({
        person: toPersonDto(person),
        typeName: type.name,
        version: row.version!,
        createdAt: row.createdAt,
      })),
      total,
    };
  }

  /** The new photo, for those who decide about it. */
  async read(actor: AuthUser, personId: string): Promise<Buffer> {
    await this.findPerson(this.prisma, actor, personId);
    return this.readWaiting(personId);
  }

  async readWaiting(personId: string): Promise<Buffer> {
    const row = await this.prisma.photoSubmission.findUnique({
      where: { personId },
    });
    return this.readFile(personId, row?.version);
  }

  async readCurrent(personId: string): Promise<Buffer> {
    const { photoVersion } = await this.prisma.person.findUniqueOrThrow({
      where: { id: personId },
      select: { photoVersion: true },
    });
    return this.readFile(personId, photoVersion);
  }

  /** From the cardholder. Replaces one that is still waiting. */
  async submit(personId: string, image: Buffer): Promise<void> {
    await this.assertNotBlocked(this.prisma, personId);
    const version = randomUUID();
    await this.storage.write(
      photoKey(personId, version),
      await toSafeWebp(image, PHOTO_MAX_SIZE),
    );
    let replaced: string | null | undefined;
    try {
      replaced = await this.prisma.$transaction(async (tx) => {
        await lockPerson(tx, personId);
        const person = await this.assertNotBlocked(tx, personId);
        const before = await tx.photoSubmission.findUnique({
          where: { personId },
        });
        const data = { version, refusedReason: null, createdAt: new Date() };
        await tx.photoSubmission.upsert({
          where: { personId },
          create: { personId, ...data },
          update: data,
        });
        await this.record(tx, 'person.photo_submitted', personId);
        await this.notifications.notifyHolders(
          tx,
          { permission: 'person.manage', personTypeId: person.typeId },
          {
            kind: 'PHOTO_SUBMITTED',
            subject: person.fullName,
            entityId: personId,
          },
        );
        return before?.version;
      });
    } catch (error) {
      await this.removeFile(personId, version);
      throw error;
    }
    await this.removeFile(personId, replaced);
  }

  async approve(
    actor: AuthUser,
    personId: string,
    version: string,
  ): Promise<void> {
    const replaced = await this.prisma.$transaction(async (tx) => {
      await lockPerson(tx, personId);
      const person = await this.findPerson(tx, actor, personId);
      const { count } = await tx.photoSubmission.deleteMany({
        where: { personId, version },
      });
      assertDecided(count);
      await tx.person.update({
        where: { id: personId },
        data: { photoVersion: version },
      });
      await this.record(tx, 'person.photo_approved', personId);
      return person.photoVersion;
    });
    await this.removeFile(personId, replaced);
  }

  async refuse(
    actor: AuthUser,
    personId: string,
    { version, reason }: RefusePhotoDto,
  ): Promise<void> {
    const person = await this.prisma.$transaction(async (tx) => {
      await lockPerson(tx, personId);
      const person = await this.findPerson(tx, actor, personId);
      const { count } = await tx.photoSubmission.updateMany({
        where: { personId, version },
        data: { version: null, refusedReason: reason },
      });
      assertDecided(count);
      await this.record(tx, 'person.photo_refused', personId, reason);
      return person;
    });
    await this.removeFile(personId, version);
    if (person.email) void this.emailRefusal(person, person.email, reason);
  }

  /** The portal shows the reason too, so a failed email is only logged. */
  private async emailRefusal(
    { fullName }: { fullName: string },
    email: string,
    reason: string,
  ): Promise<void> {
    try {
      const { name } = await this.settings.getBranding();
      await this.mail.send(
        photoRefusedEmail(
          name,
          { email, firstName: fullName, lastName: '' },
          reason,
          `${ENV.APP_URL}/my`,
        ),
      );
    } catch (error) {
      this.logger.error({ err: error }, 'Emailing a refused photo failed');
    }
  }

  private async findPerson(
    db: Prisma.TransactionClient,
    actor: AuthUser,
    id: string,
  ): Promise<{
    fullName: string;
    email: string | null;
    photoVersion: string | null;
  }> {
    const person = await db.person.findUnique({ where: { id } });
    if (!person) throw new AppException('NOT_FOUND');
    assertCan(actor, 'person.manage', person.typeId);
    return person;
  }

  private async assertNotBlocked(
    db: Prisma.TransactionClient,
    id: string,
  ): Promise<{ typeId: string; fullName: string }> {
    const person = await db.person.findUniqueOrThrow({ where: { id } });
    if (person.status === 'BLOCKED') {
      throw new AppException(
        'CONFLICT',
        'You are blocked. Please contact the card office.',
      );
    }
    return person;
  }

  private async readFile(
    personId: string,
    version: string | null | undefined,
  ): Promise<Buffer> {
    const photo =
      version && (await this.storage.read(photoKey(personId, version)));
    if (!photo) throw new AppException('NOT_FOUND');
    return photo;
  }

  private async removeFile(
    personId: string,
    version: string | null | undefined,
  ): Promise<void> {
    if (version) await this.storage.remove(photoKey(personId, version));
  }

  private record(
    tx: Prisma.TransactionClient,
    action: string,
    entityId: string,
    note?: string,
  ): Promise<void> {
    return this.audit.record(
      {
        action,
        entityType: 'person',
        entityId,
        after: note ? { note } : undefined,
      },
      tx,
    );
  }
}

/** Sending in and deciding about photos of one person wait for each other. */
async function lockPerson(
  tx: Prisma.TransactionClient,
  id: string,
): Promise<void> {
  await tx.$queryRaw`
    SELECT id FROM people WHERE id = ${id}::uuid FOR NO KEY UPDATE`;
}

function assertDecided(count: number): void {
  if (count === 0) {
    throw new AppException(
      'CONFLICT',
      'This photo was already decided on, or replaced by a newer one. Reload and try again.',
    );
  }
}
