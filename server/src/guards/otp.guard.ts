import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ENV } from '../config/env.config';
import { IAuthJwtPayload } from '../auth/entities/auth.entity';
import { extractOtpToken } from '../auth/auth-cookies';

@Injectable()
export class OtpGuard implements CanActivate {
  constructor(private readonly jwtService: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const token = extractOtpToken(request);
    if (!token) {
      throw new UnauthorizedException();
    }

    try {
      const payload = await this.jwtService.verifyAsync<IAuthJwtPayload>(
        token,
        { secret: ENV.JWT_ACCESS_SECRET },
      );
      if (payload.type !== 'otp' || !payload.requestId) {
        throw new UnauthorizedException();
      }
      request['user'] = payload;
    } catch {
      throw new UnauthorizedException();
    }

    return true;
  }
}
