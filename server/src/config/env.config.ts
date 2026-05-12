import { resolve } from 'node:path';
import { config } from '@dotenvx/dotenvx';
import z from 'zod';

export enum NodeEnv {
  DEVELOPMENT = 'development',
  QA = 'qa',
  TEST = 'test',
  SANDBOX = 'sandbox',
  PRODUCTION = 'production',
}

// eslint-disable-next-line no-restricted-syntax
const nodeEnv = process.env.NODE_ENV;
const envPath = resolve(process.cwd(), nodeEnv ? `.env.${nodeEnv}` : '.env');
config({
  path: envPath,
  encoding: 'utf8',
  overload: true,
  quiet: true,
  noOps: true,
  ignore: ['MISSING_ENV_FILE'],
});

const envSchema = z.object({
  PORT: z.coerce.number(),
  DATABASE_URL: z.string(),
  NODE_ENV: z.enum(NodeEnv),
  API_VERSION: z.string(),
  LOG_LEVEL: z.enum(['error', 'warn', 'info', 'debug']).default('info'),
  RATE_LIMIT_TTL_MS: z.coerce.number().default(60_000),
  RATE_LIMIT_LIMIT: z.coerce.number().default(100),
  AUTH_RATE_LIMIT_TTL_MS: z.coerce.number().default(60_000),
  AUTH_RATE_LIMIT_LIMIT: z.coerce.number().default(5),
  JWT_ACCESS_SECRET: z
    .string()
    .min(
      10,
      'JWT_ACCESS_SECRET must be set to a non-empty value of at least 10 characters',
    ),
  JWT_REFRESH_SECRET: z
    .string()
    .min(
      10,
      'JWT_REFRESH_SECRET must be set to a non-empty value of at least 10 characters',
    ),

  JWT_OTP_SECRET: z
    .string()
    .min(
      10,
      'JWT_OTP_SECRET must be set to a non-empty value of at least 10 characters',
    ),
  OTP_HMAC_SECRET: z
    .string()
    .min(
      32,
      'OTP_HMAC_SECRET must be at least 32 characters (HMAC key for short-lived OTP hashes)',
    ),
  CORS_ORIGINS: z
    .string()
    .transform((val) => val.split(',').map((s) => s.trim())),
  // MAIL_HOST: z.string(),
  // MAIL_USER: z.string(),
  // MAIL_PASS: z.string(),
  RESEND_API_KEY: z.string(),
});

// eslint-disable-next-line no-restricted-syntax -- Required for environment bootstrap
export const ENV = envSchema.parse(process.env);
