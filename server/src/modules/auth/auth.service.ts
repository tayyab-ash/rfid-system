import { Injectable } from '@nestjs/common';
import * as argon2 from 'argon2';
import { randomInt, randomUUID } from 'node:crypto';
import type { AuthSession, User } from '../../../generated/prisma/client';
import { AuditService } from '../../common/audit/audit.service';
import type { AuthUser } from '../../common/auth-user';
import { AppException } from '../../common/errors/app.exception';
import { MailService } from '../../common/mail/mail.service';
import { otpEmail } from '../../common/mail/emails';
import { toSkipTake } from '../../common/pagination';
import { getRequestContext } from '../../common/request-context';
import { ALL_PERMISSIONS } from '../../common/permissions';
import { PrismaService } from '../../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import {
  AuthTokens,
  DAY_MS,
  hashSecret,
  matchesHash,
  MINUTE_MS,
  tokenTtlMs,
} from './auth-tokens';
import type {
  MeDto,
  OtpSentDto,
  SessionPageDto,
  SessionQueryDto,
  SignInDto,
  UpdateMeDto,
} from './dto/auth.dto';
import { hashPassword } from './password';

const MAX_OTP_ATTEMPTS = 5;
const OTP_RESEND_DELAY_MS = 30_000;
const MAX_CODES_PER_WINDOW = 5;
const CODE_WINDOW_MS = 15 * MINUTE_MS;
/** How long a just-replaced refresh token still works, for parallel tabs. */
const ROTATION_GRACE_MS = 15_000;
/** Activity extends a session, but never past this age. */
const MAX_SESSION_AGE_MS = 30 * DAY_MS;

export type SessionTokens = {
  accessToken: string;
  /** Absent when another tab has just rotated it; the cookie is then kept. */
  refreshToken?: string;
};

@Injectable()
export class AuthService {
  /** Verified against when the account is unknown, so timing reveals nothing. */
  private readonly decoyHash = hashPassword(randomUUID());

  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: AuthTokens,
    private readonly mail: MailService,
    private readonly settings: SettingsService,
    private readonly audit: AuditService,
  ) {}

  /** Step 1: check the password and email a one-time code. */
  async signIn(dto: SignInDto): Promise<OtpSentDto & { otpToken: string }> {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });
    const passwordOk = await argon2.verify(
      user?.passwordHash ?? (await this.decoyHash),
      dto.password,
    );
    if (!user?.isActive || !passwordOk) {
      await this.audit.record({
        action: 'auth.sign_in_failed',
        entityType: 'user',
        entityId: user?.id,
      });
      throw new AppException('INVALID_CREDENTIALS');
    }
    return this.sendCode(user);
  }

  async resendCode(
    otpToken: string | undefined,
  ): Promise<OtpSentDto & { otpToken: string }> {
    const payload = await this.tokens.verify('otp', otpToken);
    const challenge =
      payload &&
      (await this.prisma.otpChallenge.findFirst({
        where: {
          id: payload.challengeId,
          verifiedAt: null,
          user: { isActive: true },
        },
        include: { user: true },
      }));
    if (!challenge) throw new AppException('OTP_EXPIRED');
    return this.sendCode(challenge.user);
  }

  /** Step 2: exchange a correct code for a session. */
  async verifyCode(
    otpToken: string | undefined,
    otp: string,
  ): Promise<SessionTokens> {
    const payload = await this.tokens.verify('otp', otpToken);
    if (!payload) throw new AppException('OTP_EXPIRED');
    const { challengeId, userId } = payload;

    // Counting the attempt before checking it stops parallel guessing
    const counted = await this.prisma.otpChallenge.updateMany({
      where: {
        id: challengeId,
        userId,
        verifiedAt: null,
        expiresAt: { gt: new Date() },
        attemptCount: { lt: MAX_OTP_ATTEMPTS },
        user: { isActive: true },
      },
      data: { attemptCount: { increment: 1 } },
    });
    if (counted.count === 0) throw new AppException('OTP_EXPIRED');

    const challenge = await this.prisma.otpChallenge.findUniqueOrThrow({
      where: { id: challengeId },
    });
    if (!matchesHash(`${challengeId}:${otp}`, challenge.otpHash)) {
      throw new AppException('OTP_INVALID');
    }
    return this.createSession(userId, challengeId);
  }

  /** Rotates the refresh token. A replayed old token ends the session. */
  async refresh(token: string | undefined): Promise<SessionTokens> {
    const payload = await this.tokens.verify('refresh', token);
    const session =
      payload &&
      (await this.prisma.authSession.findFirst({
        where: {
          id: payload.sessionId,
          userId: payload.userId,
          revokedAt: null,
          expiresAt: { gt: new Date() },
          user: { isActive: true },
        },
      }));
    if (!session || !token) throw new AppException('UNAUTHENTICATED');

    if (matchesHash(token, session.refreshTokenHash)) {
      return this.rotate(session);
    }
    const inGrace =
      Date.now() - session.rotatedAt.getTime() < ROTATION_GRACE_MS;
    if (inGrace && matchesHash(token, session.previousTokenHash)) {
      return { accessToken: await this.signAccess(session) };
    }

    await this.revokeSessions({ id: session.id });
    await this.audit.record({
      action: 'auth.refresh_token_reused',
      entityType: 'session',
      entityId: session.id,
      actorId: session.userId,
    });
    throw new AppException('UNAUTHENTICATED');
  }

  async signOut(refreshToken: string | undefined): Promise<void> {
    const payload = await this.tokens.verify('refresh', refreshToken);
    if (!payload) return;
    const { sessionId, userId } = payload;
    if ((await this.revokeSessions({ id: sessionId, userId })) === 0) return;
    await this.audit.record({
      action: 'auth.signed_out',
      entityType: 'session',
      entityId: sessionId,
      actorId: userId,
    });
  }

  async getMe(actor: AuthUser): Promise<MeDto> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: actor.id },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        phone: true,
        lastLoginAt: true,
      },
    });
    const permissions = actor.isSuper ? ALL_PERMISSIONS : actor.grants;
    return { ...user, permissions: [...permissions] };
  }

  async updateMe(
    actor: AuthUser,
    { firstName, lastName, phone = null }: UpdateMeDto,
  ): Promise<MeDto> {
    const where = { id: actor.id };
    const select = { firstName: true, lastName: true, phone: true };
    await this.prisma.$transaction(async (tx) => {
      const before = await tx.user.findUniqueOrThrow({ where, select });
      const data = { firstName, lastName, phone };
      const after = await tx.user.update({ where, data, select });
      await this.audit.record(
        {
          action: 'user.updated',
          entityType: 'user',
          entityId: actor.id,
          before,
          after,
        },
        tx,
      );
    });
    return this.getMe(actor);
  }

  async listSessions(
    user: AuthUser,
    query: SessionQueryDto,
  ): Promise<SessionPageDto> {
    const where = {
      userId: user.id,
      revokedAt: null,
      expiresAt: { gt: new Date() },
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.authSession.findMany({
        where,
        orderBy: [{ [query.sort]: query.order }, { id: 'asc' }],
        ...toSkipTake(query),
      }),
      this.prisma.authSession.count({ where }),
    ]);
    return {
      items: rows.map((row) => ({
        id: row.id,
        ipAddress: row.ipAddress,
        userAgent: row.userAgent,
        createdAt: row.createdAt,
        lastActiveAt: row.rotatedAt,
        isCurrent: row.id === user.sessionId,
      })),
      total,
    };
  }

  async revokeSession(user: AuthUser, sessionId: string): Promise<void> {
    const count = await this.revokeSessions({ id: sessionId, userId: user.id });
    if (count === 0) throw new AppException('NOT_FOUND');
    await this.audit.record({
      action: 'auth.session_revoked',
      entityType: 'session',
      entityId: sessionId,
    });
  }

  private async sendCode(
    user: User,
  ): Promise<OtpSentDto & { otpToken: string }> {
    const now = Date.now();
    const recent = await this.prisma.otpChallenge.findMany({
      where: {
        userId: user.id,
        createdAt: { gt: new Date(now - CODE_WINDOW_MS) },
      },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true, verifiedAt: true },
    });
    const unused = recent.filter((challenge) => !challenge.verifiedAt);
    const isTooSoon =
      unused.length > 0 &&
      now - unused[0].createdAt.getTime() < OTP_RESEND_DELAY_MS;
    if (isTooSoon || unused.length >= MAX_CODES_PER_WINDOW) {
      throw new AppException(
        'RATE_LIMITED',
        isTooSoon
          ? 'A code was just sent. Please wait a moment before asking for another.'
          : 'Too many codes requested. Please try again in 15 minutes.',
      );
    }

    const challengeId = randomUUID();
    const otp = randomInt(0, 1_000_000).toString().padStart(6, '0');
    const expiresAt = new Date(now + tokenTtlMs('otp'));
    await this.prisma.$transaction([
      // Only the newest code works
      this.prisma.otpChallenge.updateMany({
        where: { userId: user.id, verifiedAt: null },
        data: { expiresAt: new Date(now) },
      }),
      this.prisma.otpChallenge.create({
        data: {
          id: challengeId,
          userId: user.id,
          otpHash: hashSecret(`${challengeId}:${otp}`),
          expiresAt,
        },
      }),
    ]);

    try {
      const { name } = await this.settings.getBranding();
      await this.mail.send(otpEmail(name, user, otp));
    } catch (error) {
      // An unsent code must not block an immediate retry
      await this.prisma.otpChallenge.delete({ where: { id: challengeId } });
      throw error;
    }

    return {
      otpToken: await this.tokens.sign('otp', { userId: user.id, challengeId }),
      destination: user.email.replace(/^(.)[^@]*/, '$1***'),
      expiresAt,
      resendAt: new Date(now + OTP_RESEND_DELAY_MS),
    };
  }

  private async createSession(
    userId: string,
    challengeId: string,
  ): Promise<SessionTokens> {
    const sessionId = randomUUID();
    const now = new Date();
    const refreshToken = await this.tokens.sign('refresh', {
      userId,
      sessionId,
    });
    const context = getRequestContext();

    await this.prisma.$transaction(async (tx) => {
      const used = await tx.otpChallenge.updateMany({
        where: { id: challengeId, verifiedAt: null },
        data: { verifiedAt: now },
      });
      if (used.count === 0) throw new AppException('OTP_EXPIRED');
      await tx.authSession.create({
        data: {
          id: sessionId,
          userId,
          refreshTokenHash: hashSecret(refreshToken),
          expiresAt: new Date(now.getTime() + tokenTtlMs('refresh')),
          ipAddress: context?.ipAddress,
          userAgent: context?.userAgent,
        },
      });
      await tx.user.update({
        where: { id: userId },
        data: { lastLoginAt: now },
      });
      await this.audit.record(
        {
          action: 'auth.signed_in',
          entityType: 'session',
          entityId: sessionId,
          actorId: userId,
        },
        tx,
      );
    });

    return {
      accessToken: await this.tokens.sign('access', { userId, sessionId }),
      refreshToken,
    };
  }

  private async rotate(session: AuthSession): Promise<SessionTokens> {
    const now = Date.now();
    const refreshToken = await this.tokens.sign('refresh', {
      userId: session.userId,
      sessionId: session.id,
    });
    const rotated = await this.prisma.authSession.updateMany({
      // Matching on the old hash lets only one of several parallel calls win
      where: {
        id: session.id,
        revokedAt: null,
        refreshTokenHash: session.refreshTokenHash,
      },
      data: {
        refreshTokenHash: hashSecret(refreshToken),
        previousTokenHash: session.refreshTokenHash,
        rotatedAt: new Date(now),
        expiresAt: new Date(
          Math.min(
            now + tokenTtlMs('refresh'),
            session.createdAt.getTime() + MAX_SESSION_AGE_MS,
          ),
        ),
      },
    });
    const accessToken = await this.signAccess(session);
    return rotated.count === 1
      ? { accessToken, refreshToken }
      : { accessToken };
  }

  private signAccess(session: AuthSession): Promise<string> {
    return this.tokens.sign('access', {
      userId: session.userId,
      sessionId: session.id,
    });
  }

  private async revokeSessions(where: {
    id?: string;
    userId?: string;
  }): Promise<number> {
    const { count } = await this.prisma.authSession.updateMany({
      where: { ...where, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return count;
  }
}
