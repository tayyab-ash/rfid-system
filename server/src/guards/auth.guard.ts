import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ENV } from '../config/env.config';
import { IAuthJwtPayload } from '../auth/entities/auth.entity';
import { extractAccessToken } from '../auth/auth-cookies';
import { PrismaService } from '../prisma/prisma.service';

const SESSION_SLIDE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const SLIDE_THRESHOLD_MS = 24 * 60 * 60 * 1000; // 1 day

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const token = extractAccessToken(request);
    if (!token) {
      throw new UnauthorizedException();
    }
    try {
      const payload = await this.jwtService.verifyAsync<IAuthJwtPayload>(
        token,
        { secret: ENV.JWT_ACCESS_SECRET },
      );
      if (payload.type !== 'access') {
        throw new UnauthorizedException();
      }
      if (!payload.sid) {
        throw new UnauthorizedException();
      }
      const session = await this.prisma.authSession.findFirst({
        where: {
          id: payload.sid,
          userId: payload.userId,
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
      });
      if (!session) {
        throw new UnauthorizedException();
      }
      if (session.expiresAt.getTime() - Date.now() < SLIDE_THRESHOLD_MS) {
        await this.prisma.authSession.update({
          where: { id: session.id },
          data: { expiresAt: new Date(Date.now() + SESSION_SLIDE_MS) },
        });
      }
      request['user'] = payload;
    } catch {
      throw new UnauthorizedException();
    }
    return true;
  }
}
