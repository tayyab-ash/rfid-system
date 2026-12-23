import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Can, CurrentUser } from '../../common/auth-user';
import type { AuthUser } from '../../common/auth-user';
import { Format } from '../../common/export/export.service';
import type { ExportFormat } from '../../common/export/export.service';
import { AppException } from '../../common/errors/app.exception';
import {
  BlockedCountDto,
  CreatePersonDto,
  PersonDto,
  PersonEventDto,
  PersonPageDto,
  PersonQueryDto,
  SetBlockedDto,
  UpdatePersonDto,
} from './dto/person.dto';
import { PeopleService } from './people.service';

export const MAX_PHOTO_BYTES = 8 * 1024 * 1024;

@Controller('people')
export class PeopleController {
  constructor(private readonly people: PeopleService) {}

  @Get()
  @Can('person.read')
  listPeople(
    @CurrentUser() actor: AuthUser,
    @Query() query: PersonQueryDto,
  ): Promise<PersonPageDto> {
    return this.people.list(actor, query);
  }

  /** Needs a typeId, because the columns depend on it. */
  @Get('export/:format')
  @Can('data.export')
  exportPeople(
    @CurrentUser() actor: AuthUser,
    @Query() query: PersonQueryDto,
    @Format() format: ExportFormat,
  ): Promise<StreamableFile> {
    return this.people.export(actor, query, format);
  }

  @Post()
  @Can('person.manage')
  createPerson(
    @CurrentUser() actor: AuthUser,
    @Body() dto: CreatePersonDto,
  ): Promise<PersonDto> {
    return this.people.create(actor, dto);
  }

  /** Blocks or unblocks up to 500 people at once. */
  @Post('blocked')
  @Can('person.block')
  @HttpCode(200)
  setBlocked(
    @CurrentUser() actor: AuthUser,
    @Body() dto: SetBlockedDto,
  ): Promise<BlockedCountDto> {
    return this.people.setBlocked(actor, dto);
  }

  @Get(':id')
  @Can('person.read')
  getPerson(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PersonDto> {
    return this.people.get(actor, id);
  }

  @Put(':id')
  @Can('person.manage')
  updatePerson(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePersonDto,
  ): Promise<PersonDto> {
    return this.people.update(actor, id, dto);
  }

  @Delete(':id')
  @Can('person.delete')
  @HttpCode(204)
  deletePerson(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.people.remove(actor, id);
  }

  @Get(':id/history')
  @Can('person.read')
  getPersonHistory(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PersonEventDto[]> {
    return this.people.history(actor, id);
  }

  /** The client adds ?v=<photoVersion>, so a cached copy is never outdated. */
  @Get(':id/photo')
  @Can('person.read')
  @SkipThrottle() // a page of people loads many photos at once
  @Header('Cache-Control', 'private, max-age=86400, immutable')
  async getPhoto(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<StreamableFile> {
    return new StreamableFile(await this.people.readPhoto(actor, id), {
      type: 'image/webp',
    });
  }

  @Put(':id/photo')
  @Can('person.manage')
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_PHOTO_BYTES, files: 1 },
    }),
  )
  setPhoto(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file?: Express.Multer.File,
  ): Promise<PersonDto> {
    if (!file) throw new AppException('BAD_REQUEST', 'Choose a photo first.');
    return this.people.setPhoto(actor, id, file.buffer);
  }

  @Delete(':id/photo')
  @Can('person.manage')
  removePhoto(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PersonDto> {
    return this.people.removePhoto(actor, id);
  }
}
