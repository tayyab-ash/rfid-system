import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { CurrentUser, SignedIn } from '../../common/auth-user';
import type { AuthUser } from '../../common/auth-user';
import { MarkReadDto, NotificationListDto } from './dto/notification.dto';
import { NotificationsService } from './notifications.service';

/** Everyone sees only their own. */
@Controller('notifications')
@SignedIn()
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  listNotifications(
    @CurrentUser() { id }: AuthUser,
  ): Promise<NotificationListDto> {
    return this.notifications.list(id);
  }

  @Post('read')
  @HttpCode(204)
  markNotificationsRead(
    @CurrentUser() { id }: AuthUser,
    @Body() dto: MarkReadDto,
  ): Promise<void> {
    return this.notifications.markRead(id, dto);
  }
}
