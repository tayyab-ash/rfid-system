import { Injectable } from '@nestjs/common';
import type { Card, CardType } from '../../../generated/prisma/client';
import type { Cardholder } from '../../common/auth-user';
import { fromDbDate, today } from '../../common/dates';
import { AppException } from '../../common/errors/app.exception';
import { PrismaService } from '../../prisma/prisma.service';
import { IN_PROGRESS } from '../cards/card-state';
import { toVoucherDto } from '../cards/card-mapping';
import { CardsService, sessionEnd } from '../cards/cards.service';
import { readSettings } from '../people/person-fields';
import { PhotoSubmissionsService } from '../people/photo-submissions.service';
import { SettingsService } from '../settings/settings.service';
import type {
  PortalCancelledDto,
  PortalCardDto,
  PortalCause,
  PortalMeDto,
} from './dto/portal.dto';

/** What cardholders see and do. Always about the one who is signed in. */
@Injectable()
export class PortalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cards: CardsService,
    private readonly photos: PhotoSubmissionsService,
    private readonly settings: SettingsService,
  ) {}

  async getMe({ personId }: Cardholder): Promise<PortalMeDto> {
    const [person, { currency }] = await Promise.all([
      this.prisma.person.findUniqueOrThrow({
        where: { id: personId },
        include: {
          type: true,
          department: { select: { name: true } },
          program: { select: { name: true } },
          session: { select: { name: true } },
          photoSubmission: true,
          cards: {
            orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
            include: { cardType: true, voucher: true },
          },
        },
      }),
      this.settings.getPayments(),
    ]);
    const reprintProblem = findReprintProblem(
      person.status === 'BLOCKED',
      person.session?.name,
    );
    // A reprint replaces the newest card of a type
    const seen = new Set<string>();
    const kept = person.cards.filter(({ status }) => status !== 'CANCELLED');
    const cards = kept.map((card): PortalCardDto => {
      const isCurrent = !seen.has(card.cardTypeId);
      seen.add(card.cardTypeId);
      const validTill = fromDbDate(card.validTill);
      const isExpired = validTill !== null && validTill < today();
      const mayReprint = isCurrent && !reprintProblem && card.cardType.isActive;
      return {
        id: card.id,
        cardNumber: card.cardNumber,
        cardTypeName: card.cardType.name,
        status: card.status as PortalCardDto['status'],
        validTill,
        isExpired,
        createdAt: card.createdAt,
        isCurrent,
        canReportLost: card.status === 'DELIVERED',
        reprintCauses: mayReprint ? causesFor(card.status, isExpired) : [],
        reprintFee: card.cardType.reprintFee.toNumber(),
        voucher: card.voucher && toVoucherDto(card.voucher),
      };
    });
    const { photoSubmission } = person;
    const { fields } = readSettings(person.type);
    return {
      fullName: person.fullName,
      identifier: person.identifier,
      identifierLabel:
        fields.find(({ field }) => field === 'identifier')?.label ?? 'ID',
      typeName: person.type.name,
      departmentName: person.department?.name ?? null,
      programName: person.program?.name ?? null,
      sessionName: person.session?.name ?? null,
      isBlocked: person.status === 'BLOCKED',
      photo: {
        version: person.photoVersion,
        waitingVersion: photoSubmission?.version ?? null,
        refusedReason: photoSubmission?.refusedReason ?? null,
      },
      reprintProblem,
      currency,
      cards,
      cancelledRequests: await this.findCancelled(person.cards),
    };
  }

  /** `cards` are all cards of one person, newest first. */
  private async findCancelled(
    cards: (Card & { cardType: CardType })[],
  ): Promise<PortalCancelledDto[]> {
    const newest = cards.filter(
      (card, index) =>
        cards.findIndex((one) => one.cardTypeId === card.cardTypeId) === index,
    );
    const cancelled = newest.filter(({ status }) => status === 'CANCELLED');
    if (cancelled.length === 0) return [];
    // Not the notes of "card.corrected", which staff write for each other
    const entries = await this.prisma.auditLog.findMany({
      where: {
        entityType: 'card',
        entityId: { in: cancelled.map(({ id }) => id) },
        action: 'card.cancelled',
      },
      orderBy: { id: 'desc' },
    });
    return cancelled.map((card) => {
      const entry = entries.find(({ entityId }) => entityId === card.id);
      return {
        id: card.id,
        cardTypeName: card.cardType.name,
        reason: (entry?.after as { note?: string } | null)?.note ?? null,
        cancelledAt: card.closedAt ?? card.updatedAt,
      };
    });
  }

  /** The card stops working at once. */
  async reportLost(
    cardholder: Cardholder,
    cardId: string,
  ): Promise<PortalMeDto> {
    const { cards } = await this.getMe(cardholder);
    const card = cards.find(({ id }) => id === cardId);
    if (!card) throw new AppException('NOT_FOUND');
    if (!card.canReportLost) {
      throw new AppException('CONFLICT', 'This card is not in use any more.');
    }
    await this.cards.reportLost(cardholder, cardId, {});
    return this.getMe(cardholder);
  }

  async requestReprint(
    cardholder: Cardholder,
    cardId: string,
    cause: PortalCause,
  ): Promise<PortalMeDto> {
    const { cards, reprintProblem } = await this.getMe(cardholder);
    const card = cards.find(({ id }) => id === cardId);
    if (!card) throw new AppException('NOT_FOUND');
    if (!card.reprintCauses.includes(cause)) {
      throw new AppException(
        'CONFLICT',
        reprintProblem ?? 'This card cannot be replaced for that reason now.',
      );
    }
    const { cardTypeId } = await this.prisma.card.findUniqueOrThrow({
      where: { id: cardId },
      select: { cardTypeId: true },
    });
    await this.cards.request(cardholder, {
      personId: cardholder.personId,
      cardTypeId,
      reprintCause: cause,
      priority: 'NORMAL',
    });
    return this.getMe(cardholder);
  }

  async sendPhoto(cardholder: Cardholder, image: Buffer): Promise<PortalMeDto> {
    await this.photos.submit(cardholder.personId, image);
    return this.getMe(cardholder);
  }
}

function findReprintProblem(
  isBlocked: boolean,
  sessionName: string | undefined,
): string | null {
  if (isBlocked) return 'You are blocked. Please contact the card office.';
  // A new card would be expired from the start
  const end = sessionEnd(sessionName);
  if (end && end < today()) {
    return 'Your session has ended. Please contact the card office for a new card.';
  }
  return null;
}

function causesFor(
  status: PortalCardDto['status'] | 'CANCELLED',
  isExpired: boolean,
): PortalCause[] {
  if (IN_PROGRESS.includes(status)) return [];
  if (status === 'LOST') return ['LOST'];
  return isExpired ? ['EXPIRED', 'LOST', 'DAMAGED'] : ['LOST', 'DAMAGED'];
}
