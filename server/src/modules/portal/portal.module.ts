import { Module } from '@nestjs/common';
import { CardsModule } from '../cards/cards.module';
import { PeopleModule } from '../people/people.module';
import { SettingsModule } from '../settings/settings.module';
import { PortalAuthService } from './portal-auth.service';
import { PortalController } from './portal.controller';
import { PortalService } from './portal.service';

/** Where cardholders help themselves, apart from everything for staff. */
@Module({
  imports: [CardsModule, PeopleModule, SettingsModule],
  controllers: [PortalController],
  providers: [PortalAuthService, PortalService],
})
export class PortalModule {}
