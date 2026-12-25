import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  StreamableFile,
} from '@nestjs/common';
import { Can, CurrentUser } from '../../common/auth-user';
import type { AuthUser } from '../../common/auth-user';
import { Format } from '../../common/export/export.service';
import type { ExportFormat } from '../../common/export/export.service';
import { AttendanceReportService } from './attendance-report.service';
import { AttendanceSetupService } from './attendance-setup.service';
import {
  AttendanceDayDto,
  AttendanceDayQueryDto,
  AttendancePeriodDto,
  AttendancePeriodQueryDto,
  AttendancePersonDayDto,
  AttendancePersonQueryDto,
} from './dto/attendance-report.dto';
import {
  HolidayDto,
  SaveHolidayDto,
  SaveScheduleDto,
  ScheduleDto,
} from './dto/attendance-setup.dto';

@Controller('reports/attendance')
export class AttendanceReportController {
  constructor(private readonly reports: AttendanceReportService) {}

  @Get('day')
  @Can('report.read')
  getAttendanceDay(
    @CurrentUser() actor: AuthUser,
    @Query() query: AttendanceDayQueryDto,
  ): Promise<AttendanceDayDto> {
    return this.reports.day(actor, query);
  }

  @Get('day/export/:format')
  @Can('data.export')
  exportAttendanceDay(
    @CurrentUser() actor: AuthUser,
    @Query() query: AttendanceDayQueryDto,
    @Format() format: ExportFormat,
  ): Promise<StreamableFile> {
    return this.reports.exportDay(actor, query, format);
  }

  @Get('period')
  @Can('report.read')
  getAttendancePeriod(
    @CurrentUser() actor: AuthUser,
    @Query() query: AttendancePeriodQueryDto,
  ): Promise<AttendancePeriodDto> {
    return this.reports.period(actor, query);
  }

  @Get('period/export/:format')
  @Can('data.export')
  exportAttendancePeriod(
    @CurrentUser() actor: AuthUser,
    @Query() query: AttendancePeriodQueryDto,
    @Format() format: ExportFormat,
  ): Promise<StreamableFile> {
    return this.reports.exportPeriod(actor, query, format);
  }

  @Get('people/:id')
  @Can('report.read')
  getPersonAttendance(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: AttendancePersonQueryDto,
  ): Promise<AttendancePersonDayDto[]> {
    return this.reports.ofPerson(actor, id, query);
  }
}

@Controller('attendance-schedules')
export class AttendanceSchedulesController {
  constructor(private readonly setup: AttendanceSetupService) {}

  @Get()
  @Can('person_type.manage')
  listAttendanceSchedules(): Promise<ScheduleDto[]> {
    return this.setup.listSchedules();
  }

  @Post()
  @Can('person_type.manage')
  createAttendanceSchedule(@Body() dto: SaveScheduleDto): Promise<ScheduleDto> {
    return this.setup.saveSchedule(dto);
  }

  @Put(':id')
  @Can('person_type.manage')
  updateAttendanceSchedule(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveScheduleDto,
  ): Promise<ScheduleDto> {
    return this.setup.saveSchedule(dto, id);
  }

  @Delete(':id')
  @Can('person_type.manage')
  @HttpCode(204)
  deleteAttendanceSchedule(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.setup.removeSchedule(id);
  }
}

@Controller('holidays')
export class HolidaysController {
  constructor(private readonly setup: AttendanceSetupService) {}

  @Get()
  @Can('person_type.manage')
  listHolidays(): Promise<HolidayDto[]> {
    return this.setup.listHolidays();
  }

  @Post()
  @Can('person_type.manage')
  createHoliday(@Body() dto: SaveHolidayDto): Promise<HolidayDto> {
    return this.setup.saveHoliday(dto);
  }

  @Put(':id')
  @Can('person_type.manage')
  updateHoliday(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveHolidayDto,
  ): Promise<HolidayDto> {
    return this.setup.saveHoliday(dto, id);
  }

  @Delete(':id')
  @Can('person_type.manage')
  @HttpCode(204)
  deleteHoliday(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.setup.removeHoliday(id);
  }
}
