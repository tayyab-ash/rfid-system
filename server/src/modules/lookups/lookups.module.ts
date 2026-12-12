import { Module } from '@nestjs/common';
import {
  AcademicSessionsController,
  DepartmentsController,
  ProgramLevelsController,
  ProgramsController,
} from './lookups.controller';
import { LookupsService } from './lookups.service';

@Module({
  controllers: [
    AcademicSessionsController,
    DepartmentsController,
    ProgramLevelsController,
    ProgramsController,
  ],
  providers: [LookupsService],
})
export class LookupsModule {}
