import { Controller, Get, Query, StreamableFile } from '@nestjs/common';
import { Can, CurrentUser, SignedIn } from '../../common/auth-user';
import type { AuthUser } from '../../common/auth-user';
import { Format } from '../../common/export/export.service';
import type { ExportFormat } from '../../common/export/export.service';
import { AuditLogService } from './audit-log.service';
import { DashboardService } from './dashboard.service';
import { AuditLogPageDto, AuditLogQueryDto } from './dto/audit-log.dto';
import { DashboardDto } from './dto/dashboard.dto';
import {
  CardReportQueryDto,
  CardReportRowDto,
  GateReportDto,
  GateReportQueryDto,
  PaymentMonthDto,
} from './dto/report.dto';
import { ReportsService } from './reports.service';

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  /** Parts the user may not see are null. */
  @Get()
  @SignedIn()
  getDashboard(@CurrentUser() actor: AuthUser): Promise<DashboardDto> {
    return this.dashboard.get(actor);
  }
}

@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('cards')
  @Can('report.read')
  getCardReport(
    @CurrentUser() actor: AuthUser,
    @Query() query: CardReportQueryDto,
  ): Promise<CardReportRowDto[]> {
    return this.reports.cards(actor, query);
  }

  @Get('cards/export/:format')
  @Can('data.export')
  exportCardReport(
    @CurrentUser() actor: AuthUser,
    @Query() query: CardReportQueryDto,
    @Format() format: ExportFormat,
  ): Promise<StreamableFile> {
    return this.reports.exportCards(actor, query, format);
  }

  /** Only for those who handle payments: other reports show no money. */
  @Get('payments')
  @Can('payment.manage')
  getPaymentReport(@CurrentUser() actor: AuthUser): Promise<PaymentMonthDto[]> {
    return this.reports.payments(actor);
  }

  @Get('gate')
  @Can('report.read')
  getGateReport(
    @CurrentUser() actor: AuthUser,
    @Query() query: GateReportQueryDto,
  ): Promise<GateReportDto> {
    return this.reports.gate(actor, query);
  }
}

@Controller('audit-log')
export class AuditLogController {
  constructor(private readonly log: AuditLogService) {}

  @Get()
  @Can('audit.read')
  listAuditLog(@Query() query: AuditLogQueryDto): Promise<AuditLogPageDto> {
    return this.log.list(query);
  }

  /** Also needs data.export for everyone, which the service checks. */
  @Get('export/:format')
  @Can('audit.read')
  exportAuditLog(
    @CurrentUser() actor: AuthUser,
    @Query() query: AuditLogQueryDto,
    @Format() format: ExportFormat,
  ): Promise<StreamableFile> {
    return this.log.export(actor, query, format);
  }
}
