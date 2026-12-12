import { Module } from '@nestjs/common';
import { PeopleController } from './people.controller';
import { PeopleService } from './people.service';
import { PersonTypesController } from './person-types.controller';
import { PersonTypesService } from './person-types.service';

@Module({
  controllers: [PeopleController, PersonTypesController],
  providers: [PeopleService, PersonTypesService],
  exports: [PersonTypesService],
})
export class PeopleModule {}
