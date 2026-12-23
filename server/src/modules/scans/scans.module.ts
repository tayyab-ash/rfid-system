import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { SettingsModule } from '../settings/settings.module';
import { DeviceApiController } from './device-api.controller';
import { DevicesController } from './devices.controller';
import { DevicesService } from './devices.service';
import { PresenceController } from './presence.controller';
import { PresenceService } from './presence.service';
import { ScanCleanupService } from './scan-cleanup.service';
import { ScansController } from './scans.controller';
import { ScansService } from './scans.service';

@Module({
  imports: [NotificationsModule, SettingsModule],
  controllers: [
    ScansController,
    PresenceController,
    DevicesController,
    DeviceApiController,
  ],
  providers: [
    ScansService,
    PresenceService,
    DevicesService,
    ScanCleanupService,
  ],
  exports: [PresenceService],
})
export class ScansModule {}
