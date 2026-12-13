import { Module } from '@nestjs/common';
import {
  PaymentSettingsController,
  SettingsController,
} from './settings.controller';
import { SettingsService } from './settings.service';

@Module({
  controllers: [SettingsController, PaymentSettingsController],
  providers: [SettingsService],
  exports: [SettingsService],
})
export class SettingsModule {}
