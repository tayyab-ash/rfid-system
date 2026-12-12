import {
  createParamDecorator,
  CustomDecorator,
  ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import type { Request } from 'express';
import { AppException } from './errors/app.exception';
import type { Permission } from './permissions';

export type AuthUser = {
  id: string;
  sessionId: string;
  /** Holds every permission, whatever `permissions` says. */
  isSuper: boolean;
  permissions: ReadonlySet<string>;
};
export type AuthenticatedRequest = Request & { user: AuthUser };

export const hasPermission = (user: AuthUser, permission: string): boolean =>
  user.isSuper || user.permissions.has(permission);

export type AccessLevel = {
  isSuper: boolean;
  permissions: Iterable<string>;
};

/** Whether the user has at least the given access. */
export const holdsAll = (user: AuthUser, target: AccessLevel): boolean =>
  user.isSuper ||
  (!target.isSuper &&
    [...target.permissions].every((key) => user.permissions.has(key)));

/**
 * Stops privilege escalation: nobody may hand out, or act on someone who has,
 * access they lack themselves.
 */
export function assertHoldsAll(
  user: AuthUser,
  target: AccessLevel,
  message: string,
): void {
  if (!holdsAll(user, target)) throw new AppException('FORBIDDEN', message);
}

export const ACCESS = 'access';
export type Access = 'public' | 'signed-in' | { permission: Permission };

// Every route needs exactly one of these. AuthGuard refuses a route with none.

/** Anyone, without signing in. */
export const Public = (): CustomDecorator =>
  SetMetadata(ACCESS, 'public' satisfies Access);

/** Any signed-in user. */
export const SignedIn = (): CustomDecorator =>
  SetMetadata(ACCESS, 'signed-in' satisfies Access);

/** Signed-in users with this permission. */
export const Can = (permission: Permission): CustomDecorator =>
  SetMetadata(ACCESS, { permission } satisfies Access);

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthUser =>
    context.switchToHttp().getRequest<AuthenticatedRequest>().user,
);
