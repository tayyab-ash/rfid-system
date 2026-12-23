import { ApiProperty } from '@nestjs/swagger';
import { ArrayMaxSize, IsOptional, IsUUID } from 'class-validator';

export const NOTIFICATION_KINDS = [
  'IMPORT_DONE',
  'IMPORT_FAILED',
  'CARD_READY',
  'REPRINT_PAID',
  'URGENT_CARD',
  'CARD_REFUSED',
  'BLOCKED_LEFT',
  'PHOTO_SUBMITTED',
] as const;
export type NotificationKindName = (typeof NOTIFICATION_KINDS)[number];

export class NotificationDto {
  id: string;
  @ApiProperty({ enum: NOTIFICATION_KINDS })
  kind: NotificationKindName;
  /** How many of these happened. The rest describes the latest. */
  count: number;
  subject: string;
  detail: string | null;
  entityId: string;
  isRead: boolean;
  createdAt: Date;
}

export class NotificationListDto {
  /** The latest ones, newest first. */
  items: NotificationDto[];
  unread: number;
}

export class MarkReadDto {
  /** Leave out to mark all of them. */
  @IsUUID(undefined, { each: true })
  @ArrayMaxSize(100)
  @IsOptional()
  ids?: string[];
}
