import { Module } from '@nestjs/common';
import { ScansModule } from '../scans/scans.module';
import { SettingsModule } from '../settings/settings.module';
import { AuditLogService } from './audit-log.service';
import { DashboardService } from './dashboard.service';
import { MovementReportService } from './movement-report.service';
import {
  AuditLogController,
  DashboardController,
  ReportsController,
} from './reports.controller';
import { ReportsService } from './reports.service';

@Module({
  imports: [ScansModule, SettingsModule],
  controllers: [DashboardController, ReportsController, AuditLogController],
  providers: [
    DashboardService,
    ReportsService,
    MovementReportService,
    AuditLogService,
  ],
})
export class ReportsModule {}
