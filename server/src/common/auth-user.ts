import {
  createParamDecorator,
  CustomDecorator,
  ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import type { Request } from 'express';
import type { GateMode } from '../../generated/prisma/client';
import { AppException } from './errors/app.exception';
import {
  Grant,
  parseGrant,
  Permission,
  PERMISSIONS_BY_TYPE,
  toGrant,
} from './permissions';

export type AuthUser = {
  id: string;
  sessionId: string;
  /** Holds every permission, whatever `grants` says. */
  isSuper: boolean;
  grants: ReadonlySet<Grant>;
};
export type AuthenticatedRequest = Request & { user: AuthUser };

/** A gate reader, signed in by its key instead of a session. */
export type AuthDevice = { id: string; name: string; mode: GateMode };
export type DeviceRequest = Request & { device: AuthDevice };

/** Someone signed in to the self-service portal. Never a user as well. */
export type Cardholder = { personId: string; sessionId: string };
export type CardholderRequest = Request & { cardholder: Cardholder };

const holds = (user: AuthUser, grant: Grant): boolean =>
  user.isSuper ||
  user.grants.has(grant) ||
  // A permission for everyone includes each single person type
  user.grants.has(parseGrant(grant).permission);

/**
 * The person types for which the user has this permission, or 'all'. Use it to
 * filter lists.
 */
export function permittedTypes(
  user: AuthUser,
  permission: Permission,
): 'all' | string[] {
  if (holds(user, permission)) return 'all';
  return [...user.grants]
    .map(parseGrant)
    .filter((grant) => grant.permission === permission)
    .map((grant) => grant.scope);
}

/** Whether the user has the permission for at least one person type. */
export function hasPermission(user: AuthUser, permission: Permission): boolean {
  const types = permittedTypes(user, permission);
  return types === 'all' || types.length > 0;
}

/** Throws unless the user has the permission for people of this type. */
export function assertCan(
  user: AuthUser,
  permission: Permission,
  personTypeId: string,
): void {
  if (!holds(user, toGrant(permission, personTypeId))) {
    throw new AppException('FORBIDDEN');
  }
}

/**
 * For what cardholders can do themselves too: staff need the permission, and
 * a cardholder can only reach their own record.
 */
export function assertCanFor(
  actor: AuthUser | Cardholder,
  permission: Permission,
  person: { id: string; typeId: string },
): void {
  if (!('personId' in actor)) assertCan(actor, permission, person.typeId);
  else if (actor.personId !== person.id) throw new AppException('NOT_FOUND');
}

/**
 * The same user, but seeing only people of the types for which they have this
 * permission. Makes any list safe to use for another purpose, such as a file.
 */
export function limitedTo(user: AuthUser, permission: Permission): AuthUser {
  const types = permittedTypes(user, permission);
  if (types === 'all') return user;
  const grants = [...PERMISSIONS_BY_TYPE]
    .flatMap((name) => types.map((type) => toGrant(name, type)))
    .filter((grant) => holds(user, grant));
  return { ...user, isSuper: false, grants: new Set(grants) };
}

export type AccessLevel = { isSuper: boolean; grants: Iterable<Grant> };

/** Whether the user has at least the given access. */
export const holdsAll = (user: AuthUser, target: AccessLevel): boolean =>
  user.isSuper ||
  (!target.isSuper && [...target.grants].every((grant) => holds(user, grant)));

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
export type Access =
  | 'public'
  | 'signed-in'
  | 'device'
  | 'cardholder'
  | { permission: Permission };

// Every route needs exactly one of these. AuthGuard refuses a route with none.

/** Anyone, without signing in. */
export const Public = (): CustomDecorator =>
  SetMetadata(ACCESS, 'public' satisfies Access);

/** Any signed-in user. */
export const SignedIn = (): CustomDecorator =>
  SetMetadata(ACCESS, 'signed-in' satisfies Access);

/** Gate readers, by the key in their X-Device-Key header. No users. */
export const ForDevices = (): CustomDecorator =>
  SetMetadata(ACCESS, 'device' satisfies Access);

/** People signed in to the self-service portal. No users. */
export const ForCardholders = (): CustomDecorator =>
  SetMetadata(ACCESS, 'cardholder' satisfies Access);

/**
 * Signed-in users with this permission. For permissions given by person type,
 * having it for any type opens the route; the service checks the exact one.
 */
export const Can = (permission: Permission): CustomDecorator =>
  SetMetadata(ACCESS, { permission } satisfies Access);

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthUser =>
    context.switchToHttp().getRequest<AuthenticatedRequest>().user,
);

export const CurrentDevice = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthDevice =>
    context.switchToHttp().getRequest<DeviceRequest>().device,
);

export const CurrentCardholder = createParamDecorator(
  (_data: unknown, context: ExecutionContext): Cardholder =>
    context.switchToHttp().getRequest<CardholderRequest>().cardholder,
);
