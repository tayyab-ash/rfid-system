import { Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import type { Device, Prisma } from '../../../generated/prisma/client';
import { AuditService } from '../../common/audit/audit.service';
import { AppException } from '../../common/errors/app.exception';
import { PrismaService } from '../../prisma/prisma.service';
import { hashSecret } from '../auth/auth-tokens';
import type {
  DeviceDto,
  DeviceKeyDto,
  DeviceOptionDto,
  SaveDeviceDto,
} from './dto/device.dto';

const toDto = (device: Device): DeviceDto => ({
  id: device.id,
  name: device.name,
  isActive: device.isActive,
  mode: device.mode,
  keyHint: device.keyHint,
  lastSeenAt: device.lastSeenAt,
  createdAt: device.createdAt,
});

function createKey(): { key: string; keyHash: string; keyHint: string } {
  const key = `rfid_${randomBytes(32).toString('base64url')}`;
  return { key, keyHash: hashSecret(key), keyHint: key.slice(-4) };
}

@Injectable()
export class DevicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(): Promise<DeviceDto[]> {
    const devices = await this.prisma.device.findMany({
      orderBy: { name: 'asc' },
    });
    return devices.map(toDto);
  }

  listOptions(): Promise<DeviceOptionDto[]> {
    return this.prisma.device.findMany({
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    });
  }

  create({ name, isActive, mode }: SaveDeviceDto): Promise<DeviceKeyDto> {
    return this.prisma.$transaction(async (tx) => {
      await this.assertNameIsFree(tx, name);
      const { key, ...stored } = createKey();
      const device = await tx.device.create({
        data: { name, isActive, mode, ...stored },
      });
      await this.record(tx, 'device.created', device);
      return { device: toDto(device), key };
    });
  }

  update(
    id: string,
    { name, isActive, mode }: SaveDeviceDto,
  ): Promise<DeviceDto> {
    return this.prisma.$transaction(async (tx) => {
      await this.assertNameIsFree(tx, name, id);
      const before = await this.find(tx, id);
      const device = await tx.device.update({
        where: { id },
        data: { name, isActive, mode },
      });
      await this.record(tx, 'device.updated', device, before);
      return toDto(device);
    });
  }

  /** Gives the device a new key. The old one stops working at once. */
  replaceKey(id: string): Promise<DeviceKeyDto> {
    return this.prisma.$transaction(async (tx) => {
      await this.find(tx, id);
      const { key, ...stored } = createKey();
      const device = await tx.device.update({ where: { id }, data: stored });
      await this.record(tx, 'device.key_replaced', device);
      return { device: toDto(device), key };
    });
  }

  remove(id: string): Promise<void> {
    return this.prisma.$transaction(async (tx) => {
      const device = await this.find(tx, id);
      if (await tx.scan.findFirst({ where: { deviceId: id } })) {
        throw new AppException(
          'CONFLICT',
          'This device is in the scan log, which must be kept. Switch it off instead.',
        );
      }
      await tx.device.delete({ where: { id } });
      await this.record(tx, 'device.deleted', device);
    });
  }

  private async find(
    tx: Prisma.TransactionClient,
    id: string,
  ): Promise<Device> {
    const device = await tx.device.findUnique({ where: { id } });
    if (!device) throw new AppException('NOT_FOUND');
    return device;
  }

  private async assertNameIsFree(
    tx: Prisma.TransactionClient,
    name: string,
    ownId?: string,
  ): Promise<void> {
    const other = await tx.device.findFirst({
      where: {
        name: { equals: name, mode: 'insensitive' },
        id: { not: ownId },
      },
    });
    if (!other) return;
    throw new AppException('VALIDATION_FAILED', undefined, {
      name: ['Another device has this name'],
    });
  }

  private record(
    tx: Prisma.TransactionClient,
    action: string,
    { id, name, isActive, mode }: Device,
    before?: Device,
  ): Promise<void> {
    return this.audit.record(
      {
        action,
        entityType: 'device',
        entityId: id,
        before: before && {
          name: before.name,
          isActive: before.isActive,
          mode: before.mode,
        },
        after: { name, isActive, mode },
      },
      tx,
    );
  }
}
