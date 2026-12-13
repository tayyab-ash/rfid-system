import { Module } from '@nestjs/common';
import { AuditLogService } from './audit-log.service';
import { DashboardService } from './dashboard.service';
import {
  AuditLogController,
  DashboardController,
  ReportsController,
} from './reports.controller';
import { ReportsService } from './reports.service';

@Module({
  controllers: [DashboardController, ReportsController, AuditLogController],
  providers: [DashboardService, ReportsService, AuditLogService],
})
export class ReportsModule {}
