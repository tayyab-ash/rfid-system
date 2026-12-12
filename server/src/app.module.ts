import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import type { Request } from 'express';
import { LoggerModule } from 'nestjs-pino';
import { CommonModule } from './common/common.module';
import { AllExceptionsFilter } from './common/errors/all-exceptions.filter';
import { AuthGuard } from './common/guards/auth.guard';
import { OriginGuard } from './common/guards/origin.guard';
import { loggerOptions } from './config/logger.config';
import { ENV } from './config/env.config';
import { AuthModule } from './modules/auth/auth.module';
import { MINUTE_MS } from './modules/auth/auth-tokens';
import { HealthController } from './modules/health/health.controller';
import { PrismaModule } from './prisma/prisma.module';

const bodyEmail = (req: Request): string => {
  const email = (req.body as { email?: unknown } | undefined)?.email;
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
};

@Module({
  imports: [
    LoggerModule.forRoot(loggerOptions),
    ThrottlerModule.forRoot([
      {
        name: 'default',
        ttl: ENV.RATE_LIMIT_TTL_MS,
        limit: ENV.RATE_LIMIT_LIMIT,
      },
      {
        // Limits guessing at one account from many addresses. Only sign-in.
        name: 'account',
        ttl: 15 * MINUTE_MS,
        limit: 20,
        getTracker: (req): string => bodyEmail(req as Request),
        skipIf: (context): boolean => context.getHandler().name !== 'signIn',
      },
    ]),
    PrismaModule,
    CommonModule,
    AuthModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    // Guards run in this order
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: OriginGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
})
export class AppModule {}
