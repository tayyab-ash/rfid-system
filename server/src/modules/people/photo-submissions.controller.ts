import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  StreamableFile,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { Can, CurrentUser } from '../../common/auth-user';
import type { AuthUser } from '../../common/auth-user';
import { SearchQueryDto } from '../../common/pagination';
import {
  ApprovePhotoDto,
  PhotoSubmissionPageDto,
  RefusePhotoDto,
} from './dto/photo-submission.dto';
import { PhotoSubmissionsService } from './photo-submissions.service';

/** For staff: photos from the portal that wait for a decision. */
@Controller('photo-submissions')
@Can('person.manage')
export class PhotoSubmissionsController {
  constructor(private readonly submissions: PhotoSubmissionsService) {}

  @Get()
  listPhotoSubmissions(
    @CurrentUser() actor: AuthUser,
    @Query() query: SearchQueryDto,
  ): Promise<PhotoSubmissionPageDto> {
    return this.submissions.list(actor, query);
  }

  /** The client adds ?v=<version>, so a cached copy is never outdated. */
  @Get(':personId/photo')
  @SkipThrottle() // a page of these loads many photos at once
  @Header('Cache-Control', 'private, max-age=86400, immutable')
  async getSubmittedPhoto(
    @CurrentUser() actor: AuthUser,
    @Param('personId', ParseUUIDPipe) personId: string,
  ): Promise<StreamableFile> {
    return new StreamableFile(await this.submissions.read(actor, personId), {
      type: 'image/webp',
    });
  }

  @Post(':personId/approve')
  @HttpCode(204)
  approvePhoto(
    @CurrentUser() actor: AuthUser,
    @Param('personId', ParseUUIDPipe) personId: string,
    @Body() { version }: ApprovePhotoDto,
  ): Promise<void> {
    return this.submissions.approve(actor, personId, version);
  }

  @Post(':personId/refuse')
  @HttpCode(204)
  refusePhoto(
    @CurrentUser() actor: AuthUser,
    @Param('personId', ParseUUIDPipe) personId: string,
    @Body() dto: RefusePhotoDto,
  ): Promise<void> {
    return this.submissions.refuse(actor, personId, dto);
  }
}
