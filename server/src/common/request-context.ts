import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export type RequestContext = {
  requestId: string;
  ipAddress?: string;
  userAgent?: string;
  /** Set by AuthGuard once the session is verified. */
  userId?: string;
  /** Set by AuthGuard for a request from the self-service portal. */
  isCardholder?: boolean;
  /** The browser tab that made the request, if it is connected. */
  socketId?: string;
  /** Kinds of records it changed. Sent to all browsers when it succeeds. */
  changed: Set<string>;
};

const storage = new AsyncLocalStorage<RequestContext>();

/** Facts about the current HTTP request, available anywhere below it. */
export const getRequestContext = (): RequestContext | undefined =>
  storage.getStore();

/**
 * Tells connected browsers, once this request has succeeded, that records of
 * this kind changed. AuditService already does this for all it records.
 */
export const noteChange = (kind: string): void => {
  getRequestContext()?.changed.add(kind);
};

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
      socketId: req.get('x-socket-id')?.slice(0, 50),
      changed: new Set(),
    },
    next,
  );
}
