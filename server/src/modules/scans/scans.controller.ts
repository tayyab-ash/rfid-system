import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Query,
  StreamableFile,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Can, CurrentUser } from '../../common/auth-user';
import type { AuthUser } from '../../common/auth-user';
import { Format } from '../../common/export/export.service';
import type { ExportFormat } from '../../common/export/export.service';
import { MINUTE_MS } from '../auth/auth-tokens';
import { DevicesService } from './devices.service';
import { DeviceOptionDto } from './dto/device.dto';
import {
  CheckCardDto,
  GateCheckDto,
  ScanPageDto,
  ScanQueryDto,
} from './dto/scan.dto';
import { ScansService } from './scans.service';

@Controller('scans')
export class ScansController {
  constructor(
    private readonly scans: ScansService,
    private readonly devices: DevicesService,
  ) {}

  @Get()
  @Can('scan.read')
  listScans(
    @CurrentUser() actor: AuthUser,
    @Query() query: ScanQueryDto,
  ): Promise<ScanPageDto> {
    return this.scans.list(actor, query);
  }

  @Get('export/:format')
  @Can('data.export')
  exportScans(
    @CurrentUser() actor: AuthUser,
    @Query() query: ScanQueryDto,
    @Format() format: ExportFormat,
  ): Promise<StreamableFile> {
    return this.scans.export(actor, query, format);
  }

  /** Fills the filter of the scan log. */
  @Get('devices')
  @Can('scan.read')
  listDeviceOptions(): Promise<DeviceOptionDto[]> {
    return this.devices.listOptions();
  }

  /** The gate screen. A refused card is a normal answer, not an error. */
  @Post()
  @Can('gate.validate')
  @HttpCode(200)
  // Several gates can share one internet address
  @Throttle({ default: { limit: 1200, ttl: MINUTE_MS } })
  async checkCard(
    @CurrentUser() actor: AuthUser,
    @Body() { rfidNumber, mode }: CheckCardDto,
  ): Promise<GateCheckDto> {
    const { card, ...check } = await this.scans.check(
      { userId: actor.id },
      rfidNumber,
      mode,
    );
    return { ...check, person: card && (await this.scans.describe(card)) };
  }
}
