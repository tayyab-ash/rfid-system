import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ACCESS_COOKIE, readCookie } from '../../modules/auth/auth-cookies';
import { AuthTokens } from '../../modules/auth/auth-tokens';
import { PrismaService } from '../../prisma/prisma.service';
import {
  Access,
  ACCESS,
  AuthenticatedRequest,
  AuthUser,
  hasPermission,
} from '../auth-user';
import { AppException } from '../errors/app.exception';
import { EVERYONE } from '../permissions';
import { getRequestContext } from '../request-context';

/**
 * Applied to every route. The session, account and roles are read on each
 * request, so revoking any of them takes effect immediately.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: AuthTokens,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const access = this.reflector.getAllAndOverride<Access | undefined>(
      ACCESS,
      [context.getHandler(), context.getClass()],
    );
    if (access === 'public') return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = await this.loadUser(readCookie(request, ACCESS_COOKIE));
    if (!user) throw new AppException('UNAUTHENTICATED');

    request.user = user;
    const requestContext = getRequestContext();
    if (requestContext) requestContext.userId = user.id;

    const allowed =
      access === 'signed-in' ||
      (access !== undefined && hasPermission(user, access.permission));
    if (!allowed) throw new AppException('FORBIDDEN');
    return true;
  }

  /** One query for the session, its user and all permissions of their roles. */
  private async loadUser(token: string | undefined): Promise<AuthUser | null> {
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
}
