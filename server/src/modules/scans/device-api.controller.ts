import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiHeader } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentDevice, ForDevices } from '../../common/auth-user';
import type { AuthDevice } from '../../common/auth-user';
import { DEVICE_KEY_HEADER } from '../../common/guards/auth.guard';
import { MINUTE_MS } from '../auth/auth-tokens';
import { DeviceScanDto, DeviceStatusDto, SubmitScanDto } from './dto/scan.dto';
import { toMessage } from './judge-scan';
import { ScansService } from './scans.service';

/** All a gate reader can do with its key. See "Gate readers" in the README. */
@Controller('device')
@ForDevices()
@ApiHeader({ name: DEVICE_KEY_HEADER, required: true })
// Readers often share one internet address. Each has its own limit as well,
// see the "device" throttler in app.module.ts.
@Throttle({ default: { limit: 1200, ttl: MINUTE_MS } })
export class DeviceApiController {
  constructor(private readonly scans: ScansService) {}

  /** Lets an installer test the address and the key. */
  @Get()
  getDeviceStatus(@CurrentDevice() { name }: AuthDevice): DeviceStatusDto {
    return { name };
  }

  /** Answers 200 for refused cards too: look at `allowed`. */
  @Post('scans')
  @HttpCode(200)
  async submitDeviceScan(
    @CurrentDevice() device: AuthDevice,
    @Body() { rfidNumber }: SubmitScanDto,
  ): Promise<DeviceScanDto> {
    const { result, direction, card, scannedAt } = await this.scans.check(
      { deviceId: device.id, place: device.name },
      rfidNumber,
      device.mode,
    );
    return {
      allowed: result === 'VALID',
      result,
      direction,
      message: toMessage(result, direction),
      person: card && {
        fullName: card.person.fullName,
        identifier: card.person.identifier,
      },
      scannedAt,
    };
  }
}
