import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { AuthModule } from '../auth/auth.module';
import { AnnounceInterceptor } from './announce.interceptor';
import { RealtimeService } from './realtime.service';

@Module({
  imports: [AuthModule],
  providers: [
    RealtimeService,
    { provide: APP_INTERCEPTOR, useClass: AnnounceInterceptor },
  ],
  exports: [RealtimeService],
})
export class RealtimeModule {}
