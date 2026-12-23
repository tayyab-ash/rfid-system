import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { setTimeout as sleep } from 'node:timers/promises';
import type { CardNews, Prisma } from '../../../generated/prisma/client';
import { cardNewsEmail } from '../../common/mail/emails';
import { MailService } from '../../common/mail/mail.service';
import { ENV } from '../../config/env.config';
import { PrismaService } from '../../prisma/prisma.service';
import { MINUTE_MS } from '../auth/auth-tokens';
import { SettingsService } from '../settings/settings.service';

const CHECK_EVERY_MS = 5000;
const BATCH_SIZE = 50;
/** Email services refuse more than a few in a second. */
const PAUSE_MS = ENV.MAIL_DRIVER === 'log' ? 0 : 600;
/** Waits 5, 10, 20… minutes in between, so about 21 hours in all. */
const MAX_TRIES = 9;

const INCLUDE = {
  card: {
    include: {
      person: { include: { type: true } },
      cardType: { select: { name: true } },
      voucher: true,
    },
  },
} satisfies Prisma.CardEmailInclude;

type EmailRow = Prisma.CardEmailGetPayload<{ include: typeof INCLUDE }>;

/**
 * Tells cardholders by email what happens to their card. Only those who can
 * use the self-service portal, which the emails link to.
 *
 * Emails are saved with the change they are about and sent in the background.
 * So nobody waits for them, and none is lost when the server restarts. Made
 * for one server process: several would send each email more than once.
 */
@Injectable()
export class CardEmailsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CardEmailsService.name);
  private timer: NodeJS.Timeout;
  private sending: Promise<void> | null = null;
  private isStopping = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly settings: SettingsService,
  ) {}

  onModuleInit(): void {
    this.timer = setInterval(() => void this.sendWaiting(), CHECK_EVERY_MS);
    this.timer.unref();
  }

  async onModuleDestroy(): Promise<void> {
    clearInterval(this.timer);
    this.isStopping = true;
    await this.sending;
  }

  /** Pass the transaction of the change. */
  async queue(
    tx: Prisma.TransactionClient,
    cardIds: string[],
    news: CardNews,
    note?: string | null,
  ): Promise<void> {
    const cards = await tx.card.findMany({
      where: {
        id: { in: cardIds },
        person: { email: { not: null }, type: { hasPortal: true } },
      },
      select: { id: true },
    });
    await tx.cardEmail.createMany({
      data: cards.map(({ id }) => ({ cardId: id, news, note })),
    });
  }

  /** Sends what is due. Called again meanwhile, it waits for the same run. */
  sendWaiting(): Promise<void> {
    this.sending ??= this.sendBatch()
      .catch((error: unknown) => {
        this.logger.error({ err: error }, 'Sending card emails failed');
      })
      .finally(() => {
        this.sending = null;
      });
    return this.sending;
  }

  private async sendBatch(): Promise<void> {
    const rows = await this.prisma.cardEmail.findMany({
      where: { sendAt: { lte: new Date() } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: BATCH_SIZE,
      include: INCLUDE,
    });
    if (rows.length === 0) return;
    const { name } = await this.settings.getBranding();
    for (const row of rows) {
      if (this.isStopping) return;
      // When one fails, the others are likely to fail as well
      if (!(await this.send(row, name))) return;
      if (PAUSE_MS > 0) await sleep(PAUSE_MS);
    }
  }

  private async send(row: EmailRow, organization: string): Promise<boolean> {
    const { person, cardType, voucher, reprintCause } = row.card;
    try {
      // Either may have changed since
      if (person.email && person.type.hasPortal) {
        await this.mail.send(
          cardNewsEmail(
            organization,
            { email: person.email, firstName: person.fullName, lastName: '' },
            {
              news: row.news,
              card: cardType.name,
              isReprint: reprintCause !== null,
              fee:
                voucher?.status === 'PENDING'
                  ? `${voucher.currency} ${voucher.amount.toNumber().toLocaleString('en')}`
                  : null,
              reason: row.note,
            },
            `${ENV.APP_URL}/my`,
          ),
        );
      }
    } catch {
      // MailService has logged the cause
      await this.postpone(row);
      return false;
    }
    await this.prisma.cardEmail.deleteMany({ where: { id: row.id } });
    return true;
  }

  private async postpone({ id, cardId, tries }: EmailRow): Promise<void> {
    if (tries + 1 >= MAX_TRIES) {
      this.logger.error({ cardId }, 'Gave up on an email about a card');
      await this.prisma.cardEmail.deleteMany({ where: { id } });
      return;
    }
    await this.prisma.cardEmail.updateMany({
      where: { id },
      data: {
        tries: tries + 1,
        sendAt: new Date(Date.now() + 5 * MINUTE_MS * 2 ** tries),
      },
    });
  }
}
