import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { ACCESS_COOKIE, readCookie } from '../../modules/auth/auth-cookies';
import { hashSecret, MINUTE_MS } from '../../modules/auth/auth-tokens';
import { UserLoader } from '../../modules/auth/user-loader';
import { PrismaService } from '../../prisma/prisma.service';
import {
  Access,
  ACCESS,
  AuthDevice,
  AuthenticatedRequest,
  DeviceRequest,
  hasPermission,
} from '../auth-user';
import { AppException } from '../errors/app.exception';
import { getRequestContext } from '../request-context';

export const DEVICE_KEY_HEADER = 'x-device-key';

/**
 * Applied to every route. The session, account and roles are read on each
 * request, so revoking any of them takes effect immediately.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly users: UserLoader,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const access = this.reflector.getAllAndOverride<Access | undefined>(
      ACCESS,
      [context.getHandler(), context.getClass()],
    );
    if (access === 'public') return true;
    if (access === 'device') {
      const request = context.switchToHttp().getRequest<DeviceRequest>();
      request.device = await this.loadDevice(request);
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = await this.users.load(readCookie(request, ACCESS_COOKIE));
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

  private async loadDevice(request: Request): Promise<AuthDevice> {
    const key = request.get(DEVICE_KEY_HEADER);
    const device =
      key &&
      (await this.prisma.device.findUnique({
        where: { keyHash: hashSecret(key) },
      }));
    if (!device || !device.isActive) {
      throw new AppException(
        'UNAUTHENTICATED',
        'This device key is not valid, or the device is switched off.',
      );
    }
    const now = Date.now();
    if (!device.lastSeenAt || device.lastSeenAt.getTime() < now - MINUTE_MS) {
      await this.prisma.device.updateMany({
        where: { id: device.id },
        data: { lastSeenAt: new Date(now) },
      });
    }
    return { id: device.id, name: device.name, mode: device.mode };
  }
}
