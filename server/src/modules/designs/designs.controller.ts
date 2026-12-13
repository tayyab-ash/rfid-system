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
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes } from '@nestjs/swagger';
import { Can } from '../../common/auth-user';
import { AppException } from '../../common/errors/app.exception';
import { DesignsService } from './designs.service';
import {
  CreateDesignDto,
  DESIGN_KINDS,
  DesignDto,
  PlaceholderGroupDto,
  UpdateDesignDto,
} from './dto/design.dto';

const UPLOAD = { limits: { fileSize: 30 * 1024 * 1024, files: 1 } };
const FILE = { type: 'string', format: 'binary' };

@Controller('designs')
export class DesignsController {
  constructor(private readonly designs: DesignsService) {}

  @Get()
  @Can('design.manage')
  listDesigns(): Promise<DesignDto[]> {
    return this.designs.list();
  }

  /** Everything a design can show. */
  @Get('placeholders')
  @Can('design.manage')
  listPlaceholders(): PlaceholderGroupDto[] {
    return this.designs.placeholders();
  }

  /** Imports an .html file, or a .zip with one .html file and its images. */
  @Post()
  @Can('design.manage')
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        kind: { type: 'string', enum: [...DESIGN_KINDS] },
        file: FILE,
      },
    },
  })
  @UseInterceptors(FileInterceptor('file', UPLOAD))
  createDesign(
    @Body() dto: CreateDesignDto,
    @UploadedFile() file?: Express.Multer.File,
  ): Promise<DesignDto> {
    return this.designs.create(dto, toUpload(file));
  }

  @Put(':id')
  @Can('design.manage')
  updateDesign(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDesignDto,
  ): Promise<DesignDto> {
    return this.designs.update(id, dto);
  }

  @Put(':id/file')
  @Can('design.manage')
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { file: FILE } } })
  @UseInterceptors(FileInterceptor('file', UPLOAD))
  replaceDesignFile(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file?: Express.Multer.File,
  ): Promise<DesignDto> {
    return this.designs.replaceFile(id, toUpload(file));
  }

  /** Sent as a download, so the browser never shows the HTML on our address. */
  @Get(':id/file')
  @Can('design.manage')
  async downloadDesign(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<StreamableFile> {
    const { name, html } = await this.designs.exportHtml(id);
    const fileName = name.replace(/[^\w -]+/g, '').trim() || 'design';
    return new StreamableFile(Buffer.from(html), {
      type: 'application/octet-stream',
      disposition: `attachment; filename="${fileName}.html"`,
    });
  }

  @Get(':id/preview')
  @Can('design.manage')
  @Header('Cache-Control', 'private, no-store')
  async previewDesign(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<StreamableFile> {
    return new StreamableFile(await this.designs.preview(id), {
      type: 'image/png',
    });
  }

  @Delete(':id')
  @Can('design.manage')
  @HttpCode(204)
  deleteDesign(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.designs.remove(id);
  }
}

function toUpload(file?: Express.Multer.File): { name: string; data: Buffer } {
  if (!file) throw new AppException('BAD_REQUEST', 'Choose a file first.');
  return { name: file.originalname, data: file.buffer };
}
