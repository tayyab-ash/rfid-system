import { Module } from '@nestjs/common';
import { DesignsModule } from '../designs/designs.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { SettingsModule } from '../settings/settings.module';
import { CardEmailsService } from './card-emails.service';
import { CardTypesController } from './card-types.controller';
import { CardTypesService } from './card-types.service';
import { CardsController } from './cards.controller';
import { CardsService } from './cards.service';
import { VouchersController } from './vouchers.controller';
import { VouchersService } from './vouchers.service';

@Module({
  imports: [DesignsModule, NotificationsModule, SettingsModule],
  controllers: [CardsController, CardTypesController, VouchersController],
  providers: [
    CardEmailsService,
    CardsService,
    CardTypesService,
    VouchersService,
  ],
  exports: [CardsService, VouchersService],
})
export class CardsModule {}
