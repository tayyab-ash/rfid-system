import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/client';
import { assertCan, AuthUser } from '../../common/auth-user';
import { AppException } from '../../common/errors/app.exception';
import { PrismaService } from '../../prisma/prisma.service';
import { DAY_MS } from '../auth/auth-tokens';
import type {
  PersonDraftDto,
  SavePersonDraftDto,
} from './dto/person-draft.dto';

const MAX_DRAFTS = 50;
const KEEP_DAYS = 30;
const MAX_TEXT = 20_000;

/**
 * Half-filled forms for adding a person, so nothing is lost when one is
 * closed by mistake. Each user sees only their own.
 */
@Injectable()
export class PersonDraftsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(actor: AuthUser, typeId: string): Promise<PersonDraftDto[]> {
    assertCan(actor, 'person.manage', typeId);
    // Forgotten drafts hold personal details for no reason
    await this.prisma.personDraft.deleteMany({
      where: {
        userId: actor.id,
        updatedAt: { lt: new Date(Date.now() - KEEP_DAYS * DAY_MS) },
      },
    });
    const drafts = await this.prisma.personDraft.findMany({
      where: { userId: actor.id, typeId },
      orderBy: { updatedAt: 'desc' },
    });
    return drafts.map(toDto);
  }

  /** Creates it with this id, or saves over it. */
  async save(
    actor: AuthUser,
    id: string,
    { typeId, values }: SavePersonDraftDto,
  ): Promise<PersonDraftDto> {
    assertCan(actor, 'person.manage', typeId);
    if (JSON.stringify(values).length > MAX_TEXT) {
      throw new AppException('PAYLOAD_TOO_LARGE');
    }
    const existing = await this.prisma.personDraft.findUnique({
      where: { id },
    });
    if (existing && existing.userId !== actor.id) {
      throw new AppException('NOT_FOUND');
    }
    if (!existing) {
      const count = await this.prisma.personDraft.count({
        where: { userId: actor.id },
      });
      if (count >= MAX_DRAFTS) {
        throw new AppException(
          'CONFLICT',
          'You have too many drafts. Add or delete some first.',
        );
      }
    }
    const data = { typeId, values: values as Prisma.InputJsonObject };
    return toDto(
      await this.prisma.personDraft.upsert({
        where: { id },
        create: { id, userId: actor.id, ...data },
        update: data,
      }),
    );
  }

  async remove(actor: AuthUser, id: string): Promise<void> {
    await this.prisma.personDraft.deleteMany({
      where: { id, userId: actor.id },
    });
  }
}

const toDto = (row: {
  id: string;
  typeId: string;
  values: Prisma.JsonValue;
  updatedAt: Date;
}): PersonDraftDto => ({
  id: row.id,
  typeId: row.typeId,
  values: row.values as Record<string, unknown>,
  updatedAt: row.updatedAt,
});
