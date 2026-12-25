import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import type { Request } from 'express';
import { LoggerModule } from 'nestjs-pino';
import { CommonModule } from './common/common.module';
import { AllExceptionsFilter } from './common/errors/all-exceptions.filter';
import { AuthGuard, DEVICE_KEY_HEADER } from './common/guards/auth.guard';
import { OriginGuard } from './common/guards/origin.guard';
import { loggerOptions } from './config/logger.config';
import { ENV } from './config/env.config';
import { AttendanceModule } from './modules/attendance/attendance.module';
import { AuthModule } from './modules/auth/auth.module';
import { MINUTE_MS } from './modules/auth/auth-tokens';
import { CardsModule } from './modules/cards/cards.module';
import { DesignsModule } from './modules/designs/designs.module';
import { HealthController } from './modules/health/health.controller';
import { ImportsModule } from './modules/imports/imports.module';
import { LookupsModule } from './modules/lookups/lookups.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { PeopleModule } from './modules/people/people.module';
import { PortalModule } from './modules/portal/portal.module';
import { RealtimeModule } from './modules/realtime/realtime.module';
import { ReportsModule } from './modules/reports/reports.module';
import { RolesModule } from './modules/roles/roles.module';
import { ScansModule } from './modules/scans/scans.module';
import { SettingsModule } from './modules/settings/settings.module';
import { UsersModule } from './modules/users/users.module';
import { ViewsModule } from './modules/views/views.module';
import { PrismaModule } from './prisma/prisma.module';

const bodyEmail = (req: Request): string => {
  const email = (req.body as { email?: unknown } | undefined)?.email;
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
};

const bodyIdentifier = (req: Request): string => {
  const id = (req.body as { identifier?: unknown } | undefined)?.identifier;
  return typeof id === 'string' ? id.trim().toUpperCase() : '';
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
        // Limits guessing at one account from many addresses
        name: 'account',
        ttl: 15 * MINUTE_MS,
        limit: 20,
        getTracker: (req): string => bodyEmail(req as Request),
        skipIf: (context): boolean =>
          !['signIn', 'forgotPassword'].includes(context.getHandler().name),
      },
      {
        // Limits guessing at the email of one cardholder
        name: 'portal',
        ttl: 15 * MINUTE_MS,
        limit: 20,
        getTracker: (req): string => bodyIdentifier(req as Request),
        skipIf: (context): boolean =>
          context.getHandler().name !== 'startPortalSignIn',
      },
      {
        // Stops one faulty gate reader from flooding the scan log
        name: 'device',
        ttl: MINUTE_MS,
        limit: 120,
        getTracker: (req): string =>
          (req as Request).get(DEVICE_KEY_HEADER) ?? '',
        skipIf: (context): boolean =>
          context.getHandler().name !== 'submitDeviceScan',
      },
    ]),
    PrismaModule,
    CommonModule,
    AttendanceModule,
    AuthModule,
    CardsModule,
    DesignsModule,
    ImportsModule,
    LookupsModule,
    NotificationsModule,
    PeopleModule,
    PortalModule,
    RealtimeModule,
    ReportsModule,
    RolesModule,
    ScansModule,
    SettingsModule,
    UsersModule,
    ViewsModule,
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
