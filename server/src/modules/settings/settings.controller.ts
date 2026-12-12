import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Put,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes } from '@nestjs/swagger';
import { Can, Public } from '../../common/auth-user';
import { AppException } from '../../common/errors/app.exception';
import { BrandingDto, SaveBrandingDto } from './dto/branding.dto';
import { SettingsService } from './settings.service';

const MAX_LOGO_BYTES = 2 * 1024 * 1024;

@Controller('settings/branding')
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  /** Public because the sign-in page shows it. */
  @Get()
  @Public()
  getBranding(): Promise<BrandingDto> {
    return this.settings.getBranding();
  }

  @Put()
  @Can('settings.manage')
  saveBranding(@Body() dto: SaveBrandingDto): Promise<BrandingDto> {
    return this.settings.saveBranding(dto);
  }

  /** The client adds ?v=<logoVersion>, so a cached copy is never outdated. */
  @Get('logo')
  @Public()
  @Header('Cache-Control', 'public, max-age=31536000, immutable')
  async getLogo(): Promise<StreamableFile> {
    return new StreamableFile(await this.settings.readLogo(), {
      type: 'image/webp',
    });
  }

  @Put('logo')
  @Can('settings.manage')
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: MAX_LOGO_BYTES, files: 1 } }),
  )
  setLogo(@UploadedFile() file?: Express.Multer.File): Promise<BrandingDto> {
    if (!file) throw new AppException('BAD_REQUEST', 'Choose an image first.');
    return this.settings.setLogo(file.buffer);
  }

  @Delete('logo')
  @Can('settings.manage')
  removeLogo(): Promise<BrandingDto> {
    return this.settings.removeLogo();
  }
}
