import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { PeopleModule } from '../people/people.module';
import { RealtimeModule } from '../realtime/realtime.module';
import { ImportsController } from './imports.controller';
import { ImportsService } from './imports.service';

@Module({
  imports: [NotificationsModule, PeopleModule, RealtimeModule],
  controllers: [ImportsController],
  providers: [ImportsService],
})
export class ImportsModule {}
