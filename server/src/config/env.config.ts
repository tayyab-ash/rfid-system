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

// Real environment variables win over the .env file.
config({
  path: resolve(process.cwd(), '.env'),
  encoding: 'utf8',
  quiet: true,
  noOps: true,
  ignore: ['MISSING_ENV_FILE'],
});

const secret = z.string().min(32, 'must be at least 32 characters');
const flag = z.enum(['true', 'false']).transform((value) => value === 'true');

function isTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone });
    return true;
  } catch {
    return false;
  }
}

const envSchema = z
  .object({
    NODE_ENV: z.enum(NodeEnv).default(NodeEnv.DEVELOPMENT),
    PORT: z.coerce.number().default(3009),
    LOG_LEVEL: z
      .enum(['silent', 'error', 'warn', 'info', 'debug'])
      .default('info'),
    /** Set to true only behind a reverse proxy, so client IPs are read from it. */
    TRUST_PROXY: flag.default(false),

    /** Where "today" starts and ends, for expiry dates. Default: this computer's. */
    TIMEZONE: z
      .string()
      .default(Intl.DateTimeFormat().resolvedOptions().timeZone)
      .refine(isTimeZone, 'is not a known time zone, such as Asia/Karachi'),

    DATABASE_URL: z.url(),

    JWT_ACCESS_SECRET: secret,
    JWT_REFRESH_SECRET: secret,
    JWT_OTP_SECRET: secret,
    /** HMAC key for stored OTP and refresh token hashes. */
    TOKEN_HASH_SECRET: secret,

    /** Where people open the app. Used for links in emails. */
    APP_URL: z.url().default('http://localhost:5175'),
    CORS_ORIGINS: z
      .string()
      .transform((value) => value.split(',').map((origin) => origin.trim())),
    /** Use "none" only when the client is served from a different site. */
    COOKIE_SAMESITE: z.enum(['lax', 'strict', 'none']).default('lax'),

    RATE_LIMIT_TTL_MS: z.coerce.number().default(60_000),
    RATE_LIMIT_LIMIT: z.coerce.number().default(300),
    AUTH_RATE_LIMIT_TTL_MS: z.coerce.number().default(60_000),
    AUTH_RATE_LIMIT_LIMIT: z.coerce.number().default(10),

    /** Address of Gotenberg, which turns card and voucher designs into PDFs. */
    GOTENBERG_URL: z.url().default('http://localhost:3100'),

    /** Folder for uploaded files. They are never served directly. */
    STORAGE_DIR: z.string().default('./storage'),

    /** "log" prints emails to the server console; not allowed in production. */
    MAIL_DRIVER: z.enum(['log', 'resend']).default('log'),
    MAIL_FROM: z.string().default('RFID System <onboarding@resend.dev>'),
    RESEND_API_KEY: z.string().optional(),
  })
  .superRefine((env, ctx) => {
    if (env.MAIL_DRIVER === 'resend' && !env.RESEND_API_KEY) {
      ctx.addIssue({
        code: 'custom',
        path: ['RESEND_API_KEY'],
        message: 'is required when MAIL_DRIVER=resend',
      });
    }
    if (env.NODE_ENV === NodeEnv.PRODUCTION && env.MAIL_DRIVER === 'log') {
      ctx.addIssue({
        code: 'custom',
        path: ['MAIL_DRIVER'],
        message: 'must not be "log" in production: it prints sign-in codes',
      });
    }
  });

function loadEnv(): z.infer<typeof envSchema> {
  // eslint-disable-next-line no-restricted-syntax -- the one place env is read
  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `  ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(
      `Invalid environment configuration. Compare server/.env with .env.example.\n${problems}`,
    );
  }
  return result.data;
}

export const ENV = loadEnv();

export const IS_PRODUCTION = ENV.NODE_ENV === NodeEnv.PRODUCTION;
export const IS_LOCAL =
  ENV.NODE_ENV === NodeEnv.DEVELOPMENT || ENV.NODE_ENV === NodeEnv.TEST;
