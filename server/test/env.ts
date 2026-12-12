/* eslint-disable no-restricted-syntax -- test environment bootstrap */
const testEnv: Record<string, string> = {
  NODE_ENV: 'test',
  LOG_LEVEL: 'silent',
  DATABASE_URL:
    process.env.TEST_DATABASE_URL ??
    'postgresql://rfid:rfid@localhost:5433/rfid_test',
  JWT_ACCESS_SECRET: 'a'.repeat(32),
  JWT_REFRESH_SECRET: 'r'.repeat(32),
  JWT_OTP_SECRET: 'o'.repeat(32),
  TOKEN_HASH_SECRET: 'h'.repeat(32),
  CORS_ORIGINS: 'http://localhost:5175',
  COOKIE_SAMESITE: 'lax',
  TRUST_PROXY: 'false',
  MAIL_DRIVER: 'log',
  RATE_LIMIT_LIMIT: '10000',
  AUTH_RATE_LIMIT_LIMIT: '10000',
};
Object.assign(process.env, testEnv);
