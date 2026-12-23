import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { ENV } from '../../config/env.config';

export const MINUTE_MS = 60_000;
export const DAY_MS = 24 * 60 * MINUTE_MS;

/** For the self-service portal, whose tokens are random and in the database. */
export const PORTAL_CODE_MS = 10 * MINUTE_MS;
export const PORTAL_SESSION_MS = 7 * DAY_MS;

type Payloads = {
  access: { userId: string; sessionId: string };
  refresh: { userId: string; sessionId: string };
  otp: { userId: string; challengeId: string };
};
export type TokenType = keyof Payloads;

/** Each token type has its own key, so one can never stand in for another. */
const TOKENS: Record<TokenType, { secret: string; ttlMs: number }> = {
  access: { secret: ENV.JWT_ACCESS_SECRET, ttlMs: 15 * MINUTE_MS },
  refresh: { secret: ENV.JWT_REFRESH_SECRET, ttlMs: 7 * DAY_MS },
  otp: { secret: ENV.JWT_OTP_SECRET, ttlMs: 10 * MINUTE_MS },
};

export const tokenTtlMs = (type: TokenType): number => TOKENS[type].ttlMs;

@Injectable()
export class AuthTokens {
  constructor(private readonly jwt: JwtService) {}

  sign<T extends TokenType>(type: T, payload: Payloads[T]): Promise<string> {
    const { secret, ttlMs } = TOKENS[type];
    return this.jwt.signAsync(
      { ...payload, type },
      // jwtid keeps two tokens issued in the same second different
      { secret, expiresIn: ttlMs / 1000, jwtid: randomUUID() },
    );
  }

  /** Returns null for a missing, expired, tampered or wrong-type token. */
  async verify<T extends TokenType>(
    type: T,
    token: string | undefined,
  ): Promise<Payloads[T] | null> {
    if (!token) return null;
    try {
      const payload = await this.jwt.verifyAsync<
        Payloads[T] & { type: string }
      >(token, { secret: TOKENS[type].secret, algorithms: ['HS256'] });
      return payload.type === type ? payload : null;
    } catch {
      return null;
    }
  }
}

/** Keyed hash for values we must recognise later but never store in plain form. */
export const hashSecret = (value: string): string =>
  createHmac('sha256', ENV.TOKEN_HASH_SECRET).update(value).digest('hex');

export function matchesHash(value: string, hash: string | null): boolean {
  if (!hash) return false;
  const actual = Buffer.from(hashSecret(value), 'hex');
  const expected = Buffer.from(hash, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
