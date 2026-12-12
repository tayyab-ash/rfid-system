import { Injectable, Logger } from '@nestjs/common';
import * as argon2 from 'argon2';
import { randomBytes } from 'node:crypto';
import type {
  PasswordLinkPurpose,
  User,
} from '../../../generated/prisma/client';
import { AuditService } from '../../common/audit/audit.service';
import type { AuthUser } from '../../common/auth-user';
import { AppException } from '../../common/errors/app.exception';
import { passwordLinkEmail } from '../../common/mail/emails';
import { MailService } from '../../common/mail/mail.service';
import { ENV } from '../../config/env.config';
import { PrismaService } from '../../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { DAY_MS, hashSecret, MINUTE_MS } from './auth-tokens';
import type { ChangePasswordDto, SetPasswordDto } from './dto/auth.dto';
import { hashPassword } from './password';

const LINK_TTL_MS: Record<PasswordLinkPurpose, number> = {
  INVITE: 3 * DAY_MS,
  RESET: 60 * MINUTE_MS,
};

@Injectable()
export class PasswordsService {
  private readonly logger = new Logger(PasswordsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly settings: SettingsService,
    private readonly audit: AuditService,
  ) {}

  /** Emails a new link. Links sent to this person earlier stop working. */
  async sendLink(user: User, purpose: PasswordLinkPurpose): Promise<void> {
    const token = randomBytes(32).toString('base64url');
    await this.prisma.$transaction([
      this.prisma.passwordLink.deleteMany({ where: { userId: user.id } }),
      this.prisma.passwordLink.create({
        data: {
          userId: user.id,
          purpose,
          tokenHash: hashSecret(token),
          expiresAt: new Date(Date.now() + LINK_TTL_MS[purpose]),
        },
      }),
    ]);
    const { name } = await this.settings.getBranding();
    // After "#", so the token never reaches a server log or a Referer header
    const url = `${ENV.APP_URL}/set-password#${token}`;
    await this.mail.send(passwordLinkEmail(name, user, purpose, url));
  }

  /**
   * Returns before the email is sent and never says whether the account
   * exists, so neither the answer nor its timing reveals who has one.
   */
  requestReset(email: string): void {
    this.sendReset(email).catch((error: unknown) => {
      this.logger.error({ err: error }, 'Password reset email failed');
    });
  }

  /** Finishes an invite or a reset. Signs the person out everywhere. */
  async setPassword(dto: SetPasswordDto): Promise<void> {
    const passwordHash = await hashPassword(dto.password);
    await this.prisma.$transaction(async (tx) => {
      const link = await tx.passwordLink.findFirst({
        where: {
          tokenHash: hashSecret(dto.token),
          expiresAt: { gt: new Date() },
          user: { isActive: true },
        },
      });
      if (!link) throw new AppException('LINK_EXPIRED');
      // The delete decides the winner when a link is used twice at once
      const used = await tx.passwordLink.deleteMany({
        where: { id: link.id },
      });
      if (used.count === 0) throw new AppException('LINK_EXPIRED');

      await tx.user.update({
        where: { id: link.userId },
        data: { passwordHash },
      });
      await tx.authSession.updateMany({
        where: { userId: link.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await this.audit.record(
        {
          action:
            link.purpose === 'INVITE'
              ? 'auth.invite_accepted'
              : 'auth.password_reset',
          entityType: 'user',
          entityId: link.userId,
          actorId: link.userId,
        },
        tx,
      );
    });
  }

  /** Keeps this session and ends all others. */
  async changePassword(actor: AuthUser, dto: ChangePasswordDto): Promise<void> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: actor.id },
    });
    const isCorrect =
      user.passwordHash !== null &&
      (await argon2.verify(user.passwordHash, dto.currentPassword));
    if (!isCorrect) {
      throw new AppException('VALIDATION_FAILED', undefined, {
        currentPassword: ['That is not your current password'],
      });
    }
    const passwordHash = await hashPassword(dto.newPassword);
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: actor.id }, data: { passwordHash } });
      await tx.passwordLink.deleteMany({ where: { userId: actor.id } });
      await tx.authSession.updateMany({
        where: {
          userId: actor.id,
          revokedAt: null,
          id: { not: actor.sessionId },
        },
        data: { revokedAt: new Date() },
      });
      await this.audit.record(
        {
          action: 'auth.password_changed',
          entityType: 'user',
          entityId: actor.id,
        },
        tx,
      );
    });
  }

  private async sendReset(email: string): Promise<void> {
    const user = await this.prisma.user.findFirst({
      where: {
        email,
        isActive: true,
        // At most one email a minute, so this cannot flood an inbox
        passwordLinks: {
          none: { createdAt: { gt: new Date(Date.now() - MINUTE_MS) } },
        },
      },
    });
    // Someone who never accepted their invite gets a fresh invite instead
    if (user) await this.sendLink(user, user.passwordHash ? 'RESET' : 'INVITE');
  }
}
