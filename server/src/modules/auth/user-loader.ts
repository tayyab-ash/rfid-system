import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../common/auth-user';
import { EVERYONE } from '../../common/permissions';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthTokens } from './auth-tokens';

/** Finds who an access token belongs to, for requests and web sockets. */
@Injectable()
export class UserLoader {
  constructor(
    private readonly tokens: AuthTokens,
    private readonly prisma: PrismaService,
  ) {}

  /**
   * One query for the session, its user and all permissions of their roles.
   * Null when the token, session or account is not valid any more.
   */
  async load(token: string | undefined): Promise<AuthUser | null> {
    const payload = await this.tokens.verify('access', token);
    if (!payload) return null;
    const [row] = await this.prisma.$queryRaw<
      { isSuper: boolean; grants: string[] }[]
    >`
      SELECT
        coalesce(bool_or(r.is_super), false) AS "isSuper",
        coalesce(
          array_agg(DISTINCT CASE rp.scope
            WHEN ${EVERYONE} THEN rp.permission
            ELSE rp.permission || ':' || rp.scope
          END) FILTER (WHERE rp.permission IS NOT NULL),
          '{}'
        ) AS "grants"
      FROM auth_sessions s
      JOIN users u ON u.id = s.user_id
      LEFT JOIN user_roles ur ON ur.user_id = u.id
      LEFT JOIN roles r ON r.id = ur.role_id
      LEFT JOIN role_permissions rp ON rp.role_id = r.id
      WHERE s.id = ${payload.sessionId}::uuid
        AND s.user_id = ${payload.userId}::uuid
        AND s.revoked_at IS NULL
        AND s.expires_at > now()
        AND u.is_active
      GROUP BY s.id`;
    return row
      ? {
          id: payload.userId,
          sessionId: payload.sessionId,
          isSuper: row.isSuper,
          grants: new Set(row.grants),
        }
      : null;
  }

  /** Which of these sessions may still be used. */
  async findOpenSessions(ids: string[]): Promise<Set<string>> {
    const sessions = await this.prisma.authSession.findMany({
      where: {
        id: { in: ids },
        revokedAt: null,
        expiresAt: { gt: new Date() },
        user: { isActive: true },
      },
      select: { id: true },
    });
    return new Set(sessions.map(({ id }) => id));
  }
}
