import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { ENV } from '../config/env.config';
import { IAuthJwtPayload } from '../auth/entities/auth.entity';
import { extractRefreshToken } from '../auth/auth-cookies';

/** Raw bearer token string (full JWT) for bcrypt compare against `AuthSession.refreshTokenHash`. */
export const REFRESH_TOKEN_RAW_KEY = 'refreshTokenRaw';

@Injectable()
export class RefreshGuard implements CanActivate {
  constructor(private readonly jwtService: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const token = extractRefreshToken(request);
    if (!token) {
      throw new UnauthorizedException();
    }

    try {
      const payload = await this.jwtService.verifyAsync<IAuthJwtPayload>(
        token,
        { secret: ENV.JWT_REFRESH_SECRET },
      );
      if (payload.type !== 'refresh' || !payload.sid) {
        throw new UnauthorizedException();
      }
      request['user'] = payload;
      request[REFRESH_TOKEN_RAW_KEY] = token;
    } catch {
      throw new UnauthorizedException();
    }

    return true;
  }
}
