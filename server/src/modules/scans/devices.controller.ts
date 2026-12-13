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
} from '@nestjs/common';
import { Can } from '../../common/auth-user';
import { DevicesService } from './devices.service';
import { DeviceDto, DeviceKeyDto, SaveDeviceDto } from './dto/device.dto';

/** For administrators. The readers themselves use DeviceApiController. */
@Controller('devices')
export class DevicesController {
  constructor(private readonly devices: DevicesService) {}

  @Get()
  @Can('gate.manage')
  listDevices(): Promise<DeviceDto[]> {
    return this.devices.list();
  }

  @Post()
  @Can('gate.manage')
  createDevice(@Body() dto: SaveDeviceDto): Promise<DeviceKeyDto> {
    return this.devices.create(dto);
  }

  @Put(':id')
  @Can('gate.manage')
  updateDevice(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveDeviceDto,
  ): Promise<DeviceDto> {
    return this.devices.update(id, dto);
  }

  @Post(':id/key')
  @Can('gate.manage')
  @HttpCode(200)
  replaceDeviceKey(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<DeviceKeyDto> {
    return this.devices.replaceKey(id);
  }

  @Delete(':id')
  @Can('gate.manage')
  @HttpCode(204)
  deleteDevice(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.devices.remove(id);
  }
}
