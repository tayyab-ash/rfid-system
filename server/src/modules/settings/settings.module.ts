import { Module } from '@nestjs/common';
import {
  GateSettingsController,
  PaymentSettingsController,
  SettingsController,
} from './settings.controller';
import { SettingsService } from './settings.service';

@Module({
  controllers: [
    SettingsController,
    PaymentSettingsController,
    GateSettingsController,
  ],
  providers: [SettingsService],
  exports: [SettingsService],
})
export class SettingsModule {}
