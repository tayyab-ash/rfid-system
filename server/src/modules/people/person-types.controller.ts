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
} from '@nestjs/common';
import { Can, SignedIn } from '../../common/auth-user';
import { PersonTypeDto, SavePersonTypeDto } from './dto/person-type.dto';
import { PersonTypesService } from './person-types.service';

@Controller('person-types')
export class PersonTypesController {
  constructor(private readonly types: PersonTypesService) {}

  /** Open to everyone signed in: it decides which forms and menus to show. */
  @Get()
  @SignedIn()
  listPersonTypes(): Promise<PersonTypeDto[]> {
    return this.types.list();
  }

  @Post()
  @Can('person_type.manage')
  createPersonType(@Body() dto: SavePersonTypeDto): Promise<PersonTypeDto> {
    return this.types.create(dto);
  }

  @Put(':id')
  @Can('person_type.manage')
  updatePersonType(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SavePersonTypeDto,
  ): Promise<PersonTypeDto> {
    return this.types.update(id, dto);
  }

  @Delete(':id')
  @Can('person_type.manage')
  @HttpCode(204)
  deletePersonType(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.types.remove(id);
  }
}
