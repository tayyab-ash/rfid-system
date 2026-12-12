import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthTokens } from '../../modules/auth/auth-tokens';
import { ACCESS_COOKIE, readCookie } from '../../modules/auth/auth-cookies';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthenticatedRequest, IS_PUBLIC } from '../auth-user';
import { AppException } from '../errors/app.exception';
import { getRequestContext } from '../request-context';

/**
 * Applied to every route. The session row is checked on each request, so
 * revoking a session or disabling a user takes effect immediately.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: AuthTokens,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const payload = await this.tokens.verify(
      'access',
      readCookie(request, ACCESS_COOKIE),
    );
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
        select: { id: true, userId: true },
      }));
    if (!session) throw new AppException('UNAUTHENTICATED');

    request.user = { id: session.userId, sessionId: session.id };
    const requestContext = getRequestContext();
    if (requestContext) requestContext.userId = session.userId;
    return true;
  }
}
