import type { CookieOptions, Request, Response } from 'express';
import { API_PREFIX } from '../../config/api.config';
import { ENV, IS_LOCAL } from '../../config/env.config';
import { tokenTtlMs } from './auth-tokens';

export const ACCESS_COOKIE = 'rfid_at';
export const REFRESH_COOKIE = 'rfid_rt';
export const OTP_COOKIE = 'rfid_ot';

type AuthCookie =
  | typeof ACCESS_COOKIE
  | typeof REFRESH_COOKIE
  | typeof OTP_COOKIE;

// Refresh and OTP cookies are only ever sent to the auth routes
const AUTH_PATH = `/${API_PREFIX}/auth`;
const COOKIES: Record<AuthCookie, { path: string; maxAge: number }> = {
  [ACCESS_COOKIE]: { path: '/', maxAge: tokenTtlMs('access') },
  [REFRESH_COOKIE]: { path: AUTH_PATH, maxAge: tokenTtlMs('refresh') },
  [OTP_COOKIE]: { path: AUTH_PATH, maxAge: tokenTtlMs('otp') },
};

const options = (name: AuthCookie): CookieOptions => ({
  httpOnly: true,
  secure: !IS_LOCAL,
  sameSite: ENV.COOKIE_SAMESITE,
  path: COOKIES[name].path,
});

export function setCookie(
  res: Response,
  name: AuthCookie,
  value: string,
): void {
  res.cookie(name, value, { ...options(name), maxAge: COOKIES[name].maxAge });
}

export function clearCookies(res: Response, ...names: AuthCookie[]): void {
  for (const name of names) res.clearCookie(name, options(name));
}

export function readCookie(req: Request, name: AuthCookie): string | undefined {
  const value = (req.cookies as Record<string, unknown> | undefined)?.[name];
  return typeof value === 'string' && value ? value : undefined;
}

/** For connections that do not pass through Express, such as web sockets. */
export function readCookieHeader(
  header: string | undefined,
  name: AuthCookie,
): string | undefined {
  return header
    ?.split(';')
    .map((pair) => pair.trim())
    .find((pair) => pair.startsWith(`${name}=`))
    ?.slice(name.length + 1);
}
