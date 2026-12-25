import { Module } from '@nestjs/common';
import { SettingsModule } from '../settings/settings.module';
import { AttendanceReportService } from './attendance-report.service';
import { AttendanceSetupService } from './attendance-setup.service';
import {
  AttendanceReportController,
  AttendanceSchedulesController,
  HolidaysController,
} from './attendance.controller';

@Module({
  imports: [SettingsModule],
  controllers: [
    AttendanceReportController,
    AttendanceSchedulesController,
    HolidaysController,
  ],
  providers: [AttendanceReportService, AttendanceSetupService],
})
export class AttendanceModule {}
