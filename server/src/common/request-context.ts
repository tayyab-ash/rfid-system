import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export type RequestContext = {
  requestId: string;
  ipAddress?: string;
  userAgent?: string;
  /** Set by AuthGuard once the session is verified. */
  userId?: string;
};

const storage = new AsyncLocalStorage<RequestContext>();

/** Facts about the current HTTP request, available anywhere below it. */
export const getRequestContext = (): RequestContext | undefined =>
  storage.getStore();

export function requestContextMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const requestId = randomUUID();
  res.setHeader('X-Request-Id', requestId);
  storage.run(
    {
      requestId,
      ipAddress: req.ip,
      userAgent: req.get('user-agent')?.slice(0, 500),
    },
    next,
  );
}
