import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { Can, SignedIn } from '../../common/auth-user';
import {
  LookupDto,
  LookupPageDto,
  DepartmentDto,
  DepartmentPageDto,
  LookupQueryDto,
  ProgramDto,
  ProgramPageDto,
  SaveDepartmentDto,
  SaveProgramDto,
  SaveLookupDto,
} from './dto/lookup.dto';
import { LookupsService } from './lookups.service';

// Reading is open to every signed-in user: these lists fill forms and filters.

@Controller('departments')
export class DepartmentsController {
  constructor(private readonly lookups: LookupsService) {}

  @Get()
  @SignedIn()
  listDepartments(@Query() query: LookupQueryDto): Promise<DepartmentPageDto> {
    return this.lookups.list('department', query);
  }

  @Post()
  @Can('lookup.manage')
  createDepartment(@Body() dto: SaveDepartmentDto): Promise<DepartmentDto> {
    return this.lookups.create('department', dto);
  }

  @Put(':id')
  @Can('lookup.manage')
  updateDepartment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveDepartmentDto,
  ): Promise<DepartmentDto> {
    return this.lookups.update('department', id, dto);
  }

  @Delete(':id')
  @Can('lookup.manage')
  @HttpCode(204)
  deleteDepartment(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.lookups.remove('department', id);
  }
}

@Controller('programs')
export class ProgramsController {
  constructor(private readonly lookups: LookupsService) {}

  @Get()
  @SignedIn()
  listPrograms(@Query() query: LookupQueryDto): Promise<ProgramPageDto> {
    return this.lookups.list('program', query);
  }

  @Post()
  @Can('lookup.manage')
  createProgram(@Body() dto: SaveProgramDto): Promise<ProgramDto> {
    return this.lookups.create('program', dto);
  }

  @Put(':id')
  @Can('lookup.manage')
  updateProgram(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveProgramDto,
  ): Promise<ProgramDto> {
    return this.lookups.update('program', id, dto);
  }

  @Delete(':id')
  @Can('lookup.manage')
  @HttpCode(204)
  deleteProgram(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.lookups.remove('program', id);
  }
}

@Controller('academic-sessions')
export class AcademicSessionsController {
  constructor(private readonly lookups: LookupsService) {}

  @Get()
  @SignedIn()
  listAcademicSessions(@Query() query: LookupQueryDto): Promise<LookupPageDto> {
    return this.lookups.list('academicSession', query);
  }

  @Post()
  @Can('lookup.manage')
  createAcademicSession(@Body() dto: SaveLookupDto): Promise<LookupDto> {
    return this.lookups.create('academicSession', dto);
  }

  @Put(':id')
  @Can('lookup.manage')
  updateAcademicSession(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveLookupDto,
  ): Promise<LookupDto> {
    return this.lookups.update('academicSession', id, dto);
  }

  @Delete(':id')
  @Can('lookup.manage')
  @HttpCode(204)
  deleteAcademicSession(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.lookups.remove('academicSession', id);
  }
}

@Controller('program-levels')
export class ProgramLevelsController {
  constructor(private readonly lookups: LookupsService) {}

  @Get()
  @SignedIn()
  listProgramLevels(@Query() query: LookupQueryDto): Promise<LookupPageDto> {
    return this.lookups.list('programLevel', query);
  }

  @Post()
  @Can('lookup.manage')
  createProgramLevel(@Body() dto: SaveLookupDto): Promise<LookupDto> {
    return this.lookups.create('programLevel', dto);
  }

  @Put(':id')
  @Can('lookup.manage')
  updateProgramLevel(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveLookupDto,
  ): Promise<LookupDto> {
    return this.lookups.update('programLevel', id, dto);
  }

  @Delete(':id')
  @Can('lookup.manage')
  @HttpCode(204)
  deleteProgramLevel(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.lookups.remove('programLevel', id);
  }
}
