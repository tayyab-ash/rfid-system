import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes } from '@nestjs/swagger';
import { isUUID } from 'class-validator';
import { diskStorage } from 'multer';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { Can, CurrentUser } from '../../common/auth-user';
import type { AuthUser } from '../../common/auth-user';
import { AppException } from '../../common/errors/app.exception';
import {
  ImportTemplateQueryDto,
  ImportDto,
  ImportRowPageDto,
  ImportRowQueryDto,
} from './dto/import.dto';
import { ImportsService } from './imports.service';

const MAX_UPLOAD_BYTES = 200 * 1024 * 1024;
const XLSX =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

@Controller('imports')
export class ImportsController {
  constructor(private readonly imports: ImportsService) {}

  @Post()
  @Can('person.import')
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        typeId: { type: 'string' },
        file: { type: 'string', format: 'binary' },
      },
    },
  })
  @UseInterceptors(
    FileInterceptor('file', {
      // On disk because a ZIP with photos can be large; multer picks the name
      storage: diskStorage({ destination: tmpdir() }),
      limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
    }),
  )
  async createImport(
    @CurrentUser() actor: AuthUser,
    @Body('typeId') typeId: string | undefined,
    @UploadedFile() file?: Express.Multer.File,
  ): Promise<ImportDto> {
    if (!file) throw new AppException('BAD_REQUEST', 'Choose a file first.');
    try {
      // Checked here, not in a DTO, so the uploaded file is always cleaned up
      if (!isUUID(typeId)) throw new AppException('BAD_REQUEST');
      return await this.imports.create(actor, typeId!, {
        name: file.originalname,
        path: file.path,
      });
    } finally {
      await rm(file.path, { force: true });
    }
  }

  @Get('template')
  @Can('person.import')
  async downloadTemplate(
    @CurrentUser() actor: AuthUser,
    @Query() { typeId }: ImportTemplateQueryDto,
  ): Promise<StreamableFile> {
    return toFile(await this.imports.template(actor, typeId));
  }

  @Get(':id')
  @Can('person.import')
  getImport(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ImportDto> {
    return this.imports.get(actor, id);
  }

  @Get(':id/rows')
  @Can('person.import')
  listImportRows(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ImportRowQueryDto,
  ): Promise<ImportRowPageDto> {
    return this.imports.listRows(actor, id, query);
  }

  @Get(':id/problems')
  @Can('person.import')
  async downloadProblems(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<StreamableFile> {
    return toFile(await this.imports.problemFile(actor, id));
  }

  @Post(':id/start')
  @Can('person.import')
  @HttpCode(200)
  startImport(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ImportDto> {
    return this.imports.start(actor, id);
  }

  @Delete(':id')
  @Can('person.import')
  @HttpCode(204)
  deleteImport(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.imports.remove(actor, id);
  }
}

const toFile = (file: { fileName: string; data: Buffer }): StreamableFile =>
  new StreamableFile(file.data, {
    type: XLSX,
    disposition: `attachment; filename="${file.fileName}"`,
  });
