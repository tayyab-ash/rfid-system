import { Module } from '@nestjs/common';
import { PeopleController } from './people.controller';
import { PeopleService } from './people.service';
import { PersonDraftsController } from './person-drafts.controller';
import { PersonDraftsService } from './person-drafts.service';
import { PersonTypesController } from './person-types.controller';
import { PersonTypesService } from './person-types.service';

@Module({
  controllers: [
    PeopleController,
    PersonTypesController,
    PersonDraftsController,
  ],
  providers: [PeopleService, PersonTypesService, PersonDraftsService],
  exports: [PersonTypesService],
})
export class PeopleModule {}
