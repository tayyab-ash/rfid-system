import {
  createParamDecorator,
  CustomDecorator,
  ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import type { Request } from 'express';

export type AuthUser = { id: string; sessionId: string };
export type AuthenticatedRequest = Request & { user: AuthUser };

export const IS_PUBLIC = 'isPublic';

/** Opts a route out of sign-in. Every other route requires a valid session. */
export const Public = (): CustomDecorator => SetMetadata(IS_PUBLIC, true);

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthUser =>
    context.switchToHttp().getRequest<AuthenticatedRequest>().user,
);
