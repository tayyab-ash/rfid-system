import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { HttpExceptionFilter } from './http-exception.filter';
import {
  ThrottlerModule,
  ThrottlerGuard,
  ThrottlerModuleOptions,
} from '@nestjs/throttler';
import { ENV, NodeEnv } from './config/env.config';
import { Request } from 'express';

function rateLimitTracker(req: Request): string {
  return req.ip ?? req.socket?.remoteAddress ?? 'unknown';
}

@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      useFactory: (): ThrottlerModuleOptions => ({
        errorMessage: 'Too many requests, please try again later.',
        getTracker: (req) => rateLimitTracker(req as Request),
        throttlers: [
          {
            name: 'default',
            ttl: ENV.RATE_LIMIT_TTL_MS,
            limit: ENV.RATE_LIMIT_LIMIT,
            skipIf: () => ENV.NODE_ENV === NodeEnv.TEST,
          },
        ],
      }),
    }),
    AuthModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    { provide: APP_FILTER, useClass: HttpExceptionFilter },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}
