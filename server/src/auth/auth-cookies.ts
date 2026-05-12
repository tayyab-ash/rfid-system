import type { CookieOptions, Request, Response } from 'express';
import { ENV, NodeEnv } from '../config/env.config';

export const ACCESS_TOKEN_COOKIE = 'cp_at';
export const REFRESH_TOKEN_COOKIE = 'cp_rt';
export const OTP_TOKEN_COOKIE = 'cp_ot';

const ACCESS_MAX_AGE_MS = 15 * 60 * 1000; // 15 minutes
const REFRESH_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const OTP_COOKIE_MAX_AGE_MS = 10 * 60 * 1000; // 10 minutes

function isDevOrTest(): boolean {
  return ENV.NODE_ENV === NodeEnv.DEVELOPMENT || ENV.NODE_ENV === NodeEnv.TEST;
}

function cookieBase(path: string, maxAge: number): CookieOptions {
  return {
    httpOnly: true,
    secure: !isDevOrTest(),
    sameSite: isDevOrTest() ? 'lax' : 'none',
    path,
    maxAge,
  };
}

export function setAuthCookies(
  res: Response,
  accessToken: string,
  refreshToken: string,
): void {
  res.cookie(
    ACCESS_TOKEN_COOKIE,
    accessToken,
    cookieBase('/', ACCESS_MAX_AGE_MS),
  );
  res.cookie(
    REFRESH_TOKEN_COOKIE,
    refreshToken,
    cookieBase('/auth', REFRESH_MAX_AGE_MS),
  );
}

export function clearAuthCookies(res: Response): void {
  const secure = !isDevOrTest();
  const sameSite = isDevOrTest() ? 'lax' : 'none';
  res.clearCookie(ACCESS_TOKEN_COOKIE, {
    httpOnly: true,
    secure,
    sameSite,
    path: '/',
  });
  res.clearCookie(REFRESH_TOKEN_COOKIE, {
    httpOnly: true,
    secure,
    sameSite,
    path: '/auth',
  });
}

export function setOtpCookie(res: Response, otpToken: string): void {
  res.cookie(
    OTP_TOKEN_COOKIE,
    otpToken,
    cookieBase('/auth', OTP_COOKIE_MAX_AGE_MS),
  );
}

export function clearOtpCookie(res: Response): void {
  const secure = !isDevOrTest();
  const sameSite = isDevOrTest() ? 'lax' : 'none';
  res.clearCookie(OTP_TOKEN_COOKIE, {
    httpOnly: true,
    secure,
    sameSite,
    path: '/auth',
  });
}

function extractBearerFromHeader(request: Request): string | undefined {
  const [type, token] = request.headers.authorization?.split(' ') ?? [];
  return type === 'Bearer' && token ? token : undefined;
}

/** Authorization Bearer first, then httpOnly access cookie. */
export function extractAccessToken(request: Request): string | undefined {
  const fromHeader = extractBearerFromHeader(request);
  if (fromHeader) {
    return fromHeader;
  }
  const fromCookie = request.cookies?.[ACCESS_TOKEN_COOKIE];
  return typeof fromCookie === 'string' && fromCookie.length > 0
    ? fromCookie
    : undefined;
}

/** Authorization Bearer first, then httpOnly refresh cookie (path /auth). */
export function extractRefreshToken(request: Request): string | undefined {
  const fromHeader = extractBearerFromHeader(request);
  if (fromHeader) {
    return fromHeader;
  }
  const fromCookie = request.cookies?.[REFRESH_TOKEN_COOKIE];
  return typeof fromCookie === 'string' && fromCookie.length > 0
    ? fromCookie
    : undefined;
}

/** Authorization Bearer first, then httpOnly OTP cookie (path /auth). */
export function extractOtpToken(request: Request): string | undefined {
  const fromHeader = extractBearerFromHeader(request);
  if (fromHeader) {
    return fromHeader;
  }
  const fromCookie = request.cookies?.[OTP_TOKEN_COOKIE];
  return typeof fromCookie === 'string' && fromCookie.length > 0
    ? fromCookie
    : undefined;
}
