import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { SettingsModule } from '../settings/settings.module';
import { PeopleController } from './people.controller';
import { PeopleService } from './people.service';
import { PersonDraftsController } from './person-drafts.controller';
import { PersonDraftsService } from './person-drafts.service';
import { PersonTypesController } from './person-types.controller';
import { PersonTypesService } from './person-types.service';
import { PhotoSubmissionsController } from './photo-submissions.controller';
import { PhotoSubmissionsService } from './photo-submissions.service';

@Module({
  imports: [NotificationsModule, SettingsModule],
  controllers: [
    PeopleController,
    PersonTypesController,
    PersonDraftsController,
    PhotoSubmissionsController,
  ],
  providers: [
    PeopleService,
    PersonTypesService,
    PersonDraftsService,
    PhotoSubmissionsService,
  ],
  exports: [PersonTypesService, PhotoSubmissionsService],
})
export class PeopleModule {}
