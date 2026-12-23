import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Req,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import {
  CurrentCardholder,
  ForCardholders,
  Public,
} from '../../common/auth-user';
import type { Cardholder } from '../../common/auth-user';
import { AppException } from '../../common/errors/app.exception';
import {
  clearCookies,
  PORTAL_CODE_COOKIE,
  PORTAL_COOKIE,
  readCookie,
  setCookie,
} from '../auth/auth-cookies';
import { MINUTE_MS } from '../auth/auth-tokens';
import { VerifyOtpDto } from '../auth/dto/auth.dto';
import { VouchersService } from '../cards/vouchers.service';
import { MAX_PHOTO_BYTES } from '../people/people.controller';
import { PhotoSubmissionsService } from '../people/photo-submissions.service';
import {
  PortalCodeSentDto,
  PortalMeDto,
  PortalReprintDto,
  PortalSignInDto,
} from './dto/portal.dto';
import { PortalAuthService } from './portal-auth.service';
import { PortalService } from './portal.service';

/**
 * Higher than for staff, because everyone on a campus network can share one
 * address. PortalAuthService limits the codes and guesses for each person.
 */
const SignInThrottle = (): MethodDecorator =>
  Throttle({ default: { limit: 100, ttl: MINUTE_MS } });

/** Each photo is work for the server and for staff. */
const PhotoThrottle = (): MethodDecorator =>
  Throttle({
    default: {
      limit: 5,
      ttl: 10 * MINUTE_MS,
      getTracker: (req): string =>
        readCookie(req as Request, PORTAL_COOKIE) ?? '',
    },
  });

const PHOTO_CACHE = 'private, max-age=86400, immutable';

/** The self-service portal. Its tokens travel only in HttpOnly cookies. */
@Controller('my')
export class PortalController {
  constructor(
    private readonly auth: PortalAuthService,
    private readonly portal: PortalService,
    private readonly photos: PhotoSubmissionsService,
    private readonly vouchers: VouchersService,
  ) {}

  /** Emails a code when the ID number exists and the email belongs to it. */
  @Post('sign-in')
  @Public()
  @SignInThrottle()
  @HttpCode(200)
  async startPortalSignIn(
    @Body() dto: PortalSignInDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<PortalCodeSentDto> {
    const { token, ...sent } = await this.auth.sendCode(dto);
    setCookie(res, PORTAL_CODE_COOKIE, token);
    return sent;
  }

  @Post('verify-code')
  @Public()
  @SignInThrottle()
  @HttpCode(204)
  async verifyPortalCode(
    @Body() { otp }: VerifyOtpDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    const token = await this.auth.verifyCode(
      readCookie(req, PORTAL_CODE_COOKIE),
      otp,
    );
    setCookie(res, PORTAL_COOKIE, token);
    clearCookies(res, PORTAL_CODE_COOKIE);
  }

  @Post('sign-out')
  @ForCardholders()
  @HttpCode(204)
  async signOutOfPortal(
    @CurrentCardholder() cardholder: Cardholder,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.auth.signOut(cardholder);
    clearCookies(res, PORTAL_COOKIE);
  }

  @Get()
  @ForCardholders()
  getMyCard(@CurrentCardholder() cardholder: Cardholder): Promise<PortalMeDto> {
    return this.portal.getMe(cardholder);
  }

  @Post('cards/:id/lost')
  @ForCardholders()
  @HttpCode(200)
  reportMyCardLost(
    @CurrentCardholder() cardholder: Cardholder,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PortalMeDto> {
    return this.portal.reportLost(cardholder, id);
  }

  @Post('cards/:id/reprint')
  @ForCardholders()
  @HttpCode(200)
  requestMyReprint(
    @CurrentCardholder() cardholder: Cardholder,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { cause }: PortalReprintDto,
  ): Promise<PortalMeDto> {
    return this.portal.requestReprint(cardholder, id, cause);
  }

  @Get('vouchers/:id/pdf')
  @ForCardholders()
  async downloadMyVoucher(
    @CurrentCardholder() cardholder: Cardholder,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<StreamableFile> {
    const { fileName, data } = await this.vouchers.printFile(cardholder, id);
    return new StreamableFile(data, {
      type: 'application/pdf',
      disposition: `attachment; filename="${fileName}"`,
    });
  }

  /** The client adds ?v=<version>, so a cached copy is never outdated. */
  @Get('photo')
  @ForCardholders()
  @Header('Cache-Control', PHOTO_CACHE)
  async getMyPhoto(
    @CurrentCardholder() { personId }: Cardholder,
  ): Promise<StreamableFile> {
    return new StreamableFile(await this.photos.readCurrent(personId), {
      type: 'image/webp',
    });
  }

  @Get('photo/waiting')
  @ForCardholders()
  @Header('Cache-Control', PHOTO_CACHE)
  async getMyWaitingPhoto(
    @CurrentCardholder() { personId }: Cardholder,
  ): Promise<StreamableFile> {
    return new StreamableFile(await this.photos.readWaiting(personId), {
      type: 'image/webp',
    });
  }

  /** Waits for approval. The current photo stays until then. */
  @Put('photo')
  @ForCardholders()
  @PhotoThrottle()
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
  sendMyPhoto(
    @CurrentCardholder() cardholder: Cardholder,
    @UploadedFile() file?: Express.Multer.File,
  ): Promise<PortalMeDto> {
    if (!file) throw new AppException('BAD_REQUEST', 'Choose a photo first.');
    return this.portal.sendPhoto(cardholder, file.buffer);
  }
}
