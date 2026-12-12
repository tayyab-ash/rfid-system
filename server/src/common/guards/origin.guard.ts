import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { ENV } from '../../config/env.config';
import { AppException } from '../errors/app.exception';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * CSRF protection. Browsers attach an Origin header to every write, so a write
 * from another site is rejected. A request with no Origin is not from a browser
 * page and is allowed only when it carries no cookies.
 */
@Injectable()
export class OriginGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (SAFE_METHODS.has(request.method)) return true;

    const { origin, cookie } = request.headers;
    const allowed = origin ? ENV.CORS_ORIGINS.includes(origin) : !cookie;
    if (!allowed) throw new AppException('ORIGIN_NOT_ALLOWED');
    return true;
  }
}
