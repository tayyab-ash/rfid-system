import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { randomBytes, randomInt } from 'node:crypto';
import type { Cardholder } from '../../common/auth-user';
import { AppException } from '../../common/errors/app.exception';
import { otpEmail } from '../../common/mail/emails';
import { MailService } from '../../common/mail/mail.service';
import { getRequestContext } from '../../common/request-context';
import { PrismaService } from '../../prisma/prisma.service';
import {
  DAY_MS,
  hashSecret,
  matchesHash,
  MINUTE_MS,
  PORTAL_CODE_MS,
  PORTAL_SESSION_MS,
} from '../auth/auth-tokens';
import { SettingsService } from '../settings/settings.service';
import type { PortalCodeSentDto, PortalSignInDto } from './dto/portal.dto';

const RESEND_DELAY_MS = 30_000;
const MAX_ATTEMPTS = 5;
/** The code is the only secret here, so there are few chances to guess it. */
const MAX_CODES_PER_HOUR = 5;
const MAX_CODES_PER_DAY = 10;

const newToken = (): string => randomBytes(32).toString('base64url');

const lookupHashOf = (identifier: string, email: string): string =>
  hashSecret(`portal:${identifier}\n${email}`);

/**
 * Sign-in for cardholders: ID number and email, then a code sent to that
 * email. Fully apart from the accounts of staff.
 *
 * It says which of the two details is wrong. The "portal" throttler in
 * AppModule limits guessing at the email of one ID number.
 */
@Injectable()
export class PortalAuthService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PortalAuthService.name);
  private cleanup: NodeJS.Timeout;

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly settings: SettingsService,
  ) {}

  onModuleInit(): void {
    this.cleanup = setInterval(() => void this.removeOld(), DAY_MS);
    this.cleanup.unref();
    void this.removeOld();
  }

  onModuleDestroy(): void {
    clearInterval(this.cleanup);
  }

  async sendCode({
    identifier,
    email,
  }: PortalSignInDto): Promise<PortalCodeSentDto & { token: string }> {
    const person = await this.findPerson(identifier, email);
    const lookupHash = lookupHashOf(identifier, email);
    const token = newToken();
    const otp = randomInt(0, 1_000_000).toString().padStart(6, '0');

    const { id, sentAt } = await this.prisma.$transaction(async (tx) => {
      // One at a time for the same details, or parallel requests get past
      // the limits
      await tx.$executeRaw`
        SELECT pg_advisory_xact_lock(hashtextextended(${lookupHash}, 0))`;
      const sentAt = new Date();
      assertMaySend(
        await tx.portalChallenge.findMany({
          where: {
            lookupHash,
            verifiedAt: null,
            createdAt: { gt: new Date(sentAt.getTime() - DAY_MS) },
          },
          orderBy: { createdAt: 'desc' },
          select: { createdAt: true },
        }),
        sentAt,
      );
      // Only the newest code works
      await tx.portalChallenge.updateMany({
        where: { lookupHash, verifiedAt: null, expiresAt: { gt: sentAt } },
        data: { expiresAt: sentAt },
      });
      const { id } = await tx.portalChallenge.create({
        data: {
          personId: person.id,
          lookupHash,
          tokenHash: hashSecret(token),
          otpHash: hashSecret(`${token}:${otp}`),
          expiresAt: new Date(sentAt.getTime() + PORTAL_CODE_MS),
          createdAt: sentAt,
        },
      });
      return { id, sentAt };
    });
    try {
      await this.emailCode(email, person.fullName, otp);
    } catch (error) {
      // A code that never arrived must not count, nor delay another try
      await this.prisma.portalChallenge.deleteMany({ where: { id } });
      throw error;
    }

    return {
      token,
      expiresAt: new Date(sentAt.getTime() + PORTAL_CODE_MS),
      resendAt: new Date(sentAt.getTime() + RESEND_DELAY_MS),
    };
  }

  /** Exchanges a correct code for the token of a new session. */
  async verifyCode(token: string | undefined, otp: string): Promise<string> {
    if (!token) throw new AppException('OTP_EXPIRED');
    const tokenHash = hashSecret(token);
    // Counting the attempt before checking it stops parallel guessing
    const counted = await this.prisma.portalChallenge.updateMany({
      where: {
        tokenHash,
        verifiedAt: null,
        expiresAt: { gt: new Date() },
        attemptCount: { lt: MAX_ATTEMPTS },
      },
      data: { attemptCount: { increment: 1 } },
    });
    if (counted.count === 0) throw new AppException('OTP_EXPIRED');

    const challenge = await this.prisma.portalChallenge.findUniqueOrThrow({
      where: { tokenHash },
      include: { person: { include: { type: true } } },
    });
    const { person } = challenge;
    if (!matchesHash(`${token}:${otp}`, challenge.otpHash) || !person?.email) {
      throw new AppException('OTP_INVALID');
    }
    // Staff may have changed something since the code was sent
    const isCurrent =
      person.type.hasPortal &&
      person.type.isActive &&
      lookupHashOf(person.identifier, person.email) === challenge.lookupHash;
    if (!isCurrent) throw new AppException('OTP_EXPIRED');

    const sessionToken = newToken();
    const { email } = person;
    const context = getRequestContext();
    await this.prisma.$transaction(async (tx) => {
      const used = await tx.portalChallenge.updateMany({
        where: { id: challenge.id, verifiedAt: null },
        data: { verifiedAt: new Date() },
      });
      if (used.count === 0) throw new AppException('OTP_EXPIRED');
      await tx.portalSession.create({
        data: {
          personId: person.id,
          tokenHash: hashSecret(sessionToken),
          email,
          ipAddress: context?.ipAddress,
          userAgent: context?.userAgent,
          expiresAt: new Date(Date.now() + PORTAL_SESSION_MS),
        },
      });
    });
    return sessionToken;
  }

  async signOut({ sessionId }: Cardholder): Promise<void> {
    await this.prisma.portalSession.deleteMany({ where: { id: sessionId } });
  }

  /** Throws with what is wrong, under the field it is about. */
  private async findPerson(
    identifier: string,
    email: string,
  ): Promise<{ id: string; fullName: string }> {
    // An ID number is unique within a person type only
    const people = await this.prisma.person.findMany({
      where: { identifier, type: { isActive: true } },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        fullName: true,
        email: true,
        type: { select: { hasPortal: true, pluralName: true } },
      },
    });
    if (people.length === 0) {
      throw invalid('identifier', 'This ID number does not exist');
    }
    const allowed = people.filter(({ type }) => type.hasPortal);
    if (allowed.length === 0) {
      throw invalid(
        'identifier',
        `Self-service is not switched on for ${people[0].type.pluralName}`,
      );
    }
    const person = allowed.find((one) => one.email === email);
    if (person) return person;
    throw invalid(
      'email',
      allowed.some((one) => one.email)
        ? 'This is not the email on record for this ID number'
        : 'There is no email on record for this ID number. Please contact the card office.',
    );
  }

  /** With MAIL_DRIVER=log, the code is written to the server log instead. */
  private async emailCode(
    email: string,
    fullName: string,
    otp: string,
  ): Promise<void> {
    const { name } = await this.settings.getBranding();
    await this.mail.send(
      otpEmail(
        name,
        { email, firstName: fullName, lastName: '' },
        otp,
        'If you did not try to sign in, ignore this email. Never share this code with anyone.',
      ),
    );
  }

  private async removeOld(): Promise<void> {
    try {
      const now = Date.now();
      await this.prisma.portalChallenge.deleteMany({
        where: { createdAt: { lt: new Date(now - DAY_MS) } },
      });
      await this.prisma.portalSession.deleteMany({
        where: { expiresAt: { lt: new Date(now) } },
      });
    } catch (error) {
      this.logger.error({ err: error }, 'Removing old portal sign-ins failed');
    }
  }
}

const invalid = (field: string, message: string): AppException =>
  new AppException('VALIDATION_FAILED', undefined, { [field]: [message] });

/** `unused` are the codes of the last day that nobody signed in with. */
function assertMaySend(unused: { createdAt: Date }[], now: Date): void {
  const ages = unused.map(
    ({ createdAt }) => now.getTime() - createdAt.getTime(),
  );
  if (ages.length > 0 && ages[0] < RESEND_DELAY_MS) {
    throw new AppException(
      'RATE_LIMITED',
      'A code was just sent. Please wait a moment before asking for another.',
    );
  }
  const lastHour = ages.filter((age) => age < 60 * MINUTE_MS).length;
  if (lastHour >= MAX_CODES_PER_HOUR || ages.length >= MAX_CODES_PER_DAY) {
    throw new AppException(
      'RATE_LIMITED',
      'Too many codes requested. Please try again later, or ask the card office for help.',
    );
  }
}
