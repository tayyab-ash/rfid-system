import { Injectable } from '@nestjs/common';
import type {
  AttendanceSchedule,
  Holiday,
  Prisma,
} from '../../../generated/prisma/client';
import { AuditService } from '../../common/audit/audit.service';
import { toDbDate } from '../../common/dates';
import { AppException } from '../../common/errors/app.exception';
import { PrismaService } from '../../prisma/prisma.service';
import type {
  HolidayDto,
  SaveHolidayDto,
  SaveScheduleDto,
  ScheduleDto,
} from './dto/attendance-setup.dto';

const toIso = (date: Date): string => date.toISOString().slice(0, 10);

const toScheduleDto = (row: AttendanceSchedule): ScheduleDto => ({
  id: row.id,
  typeId: row.typeId,
  startsOn: toIso(row.startsOn),
  weekdays: row.weekdays,
  startTime: row.startTime,
  graceMinutes: row.graceMinutes,
});

const toHolidayDto = (row: Holiday): HolidayDto => ({
  id: row.id,
  name: row.name,
  startsOn: toIso(row.startsOn),
  endsOn: toIso(row.endsOn),
});

/** When people are expected: the hours of each person type, and holidays. */
@Injectable()
export class AttendanceSetupService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async listSchedules(): Promise<ScheduleDto[]> {
    const rows = await this.prisma.attendanceSchedule.findMany({
      orderBy: [{ type: { createdAt: 'asc' } }, { startsOn: 'desc' }],
    });
    return rows.map(toScheduleDto);
  }

  /** Changes the one with this id, or adds one. */
  saveSchedule(dto: SaveScheduleDto, id?: string): Promise<ScheduleDto> {
    const data = {
      ...dto,
      startsOn: toDbDate(dto.startsOn),
      weekdays: [...dto.weekdays].sort((a, b) => a - b),
    };
    return this.prisma.$transaction(async (tx) => {
      const { typeId, startsOn } = data;
      const type = await tx.personType.findUnique({ where: { id: typeId } });
      if (!type) {
        throw new AppException('VALIDATION_FAILED', undefined, {
          typeId: ['Choose a person type'],
        });
      }
      const same = await tx.attendanceSchedule.findUnique({
        where: { typeId_startsOn: { typeId, startsOn } },
      });
      if (same && same.id !== id) {
        throw new AppException('CONFLICT', undefined, {
          startsOn: ['There are already hours that start on this day'],
        });
      }
      const before = id
        ? await tx.attendanceSchedule.findUniqueOrThrow({ where: { id } })
        : null;
      const row = id
        ? await tx.attendanceSchedule.update({ where: { id }, data })
        : await tx.attendanceSchedule.create({ data });
      const after = toScheduleDto(row);
      await this.record(
        tx,
        'attendance_schedule',
        after,
        before && toScheduleDto(before),
      );
      return after;
    });
  }

  async removeSchedule(id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const row = await tx.attendanceSchedule.delete({ where: { id } });
      await this.recordRemoval(tx, 'attendance_schedule', toScheduleDto(row));
    });
  }

  async listHolidays(): Promise<HolidayDto[]> {
    const rows = await this.prisma.holiday.findMany({
      orderBy: [{ startsOn: 'desc' }, { id: 'asc' }],
    });
    return rows.map(toHolidayDto);
  }

  /** Changes the one with this id, or adds one. */
  saveHoliday(dto: SaveHolidayDto, id?: string): Promise<HolidayDto> {
    if (dto.endsOn < dto.startsOn) {
      throw new AppException('VALIDATION_FAILED', undefined, {
        endsOn: ['Choose the first day or a later one'],
      });
    }
    const data = {
      name: dto.name,
      startsOn: toDbDate(dto.startsOn),
      endsOn: toDbDate(dto.endsOn),
    };
    return this.prisma.$transaction(async (tx) => {
      const before = id
        ? await tx.holiday.findUniqueOrThrow({ where: { id } })
        : null;
      const row = id
        ? await tx.holiday.update({ where: { id }, data })
        : await tx.holiday.create({ data });
      const after = toHolidayDto(row);
      await this.record(tx, 'holiday', after, before && toHolidayDto(before));
      return after;
    });
  }

  async removeHoliday(id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const row = await tx.holiday.delete({ where: { id } });
      await this.recordRemoval(tx, 'holiday', toHolidayDto(row));
    });
  }

  private record(
    tx: Prisma.TransactionClient,
    entityType: string,
    after: { id: string },
    before: object | null,
  ): Promise<void> {
    return this.audit.record(
      {
        action: `${entityType}.${before ? 'updated' : 'created'}`,
        entityType,
        entityId: after.id,
        before: before ?? undefined,
        after,
      },
      tx,
    );
  }

  private recordRemoval(
    tx: Prisma.TransactionClient,
    entityType: string,
    before: { id: string },
  ): Promise<void> {
    return this.audit.record(
      {
        action: `${entityType}.deleted`,
        entityType,
        entityId: before.id,
        before,
      },
      tx,
    );
  }
}
