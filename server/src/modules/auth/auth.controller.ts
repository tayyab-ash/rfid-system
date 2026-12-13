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
  Req,
  Res,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { CurrentUser, Public, SignedIn } from '../../common/auth-user';
import type { AuthUser } from '../../common/auth-user';
import { ENV } from '../../config/env.config';
import {
  ACCESS_COOKIE,
  clearCookies,
  OTP_COOKIE,
  readCookie,
  REFRESH_COOKIE,
  setCookie,
} from './auth-cookies';
import { AuthService, SessionTokens } from './auth.service';
import {
  ChangePasswordDto,
  ForgotPasswordDto,
  MeDto,
  OtpSentDto,
  SessionPageDto,
  SessionQueryDto,
  SetPasswordDto,
  SignInDto,
  UpdateMeDto,
  VerifyOtpDto,
} from './dto/auth.dto';
import { PasswordsService } from './passwords.service';

const StrictThrottle = (): MethodDecorator =>
  Throttle({
    default: {
      limit: ENV.AUTH_RATE_LIMIT_LIMIT,
      ttl: ENV.AUTH_RATE_LIMIT_TTL_MS,
    },
  });

/** Tokens travel only in HttpOnly cookies, never in a response body. */
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly passwords: PasswordsService,
  ) {}

  @Post('sign-in')
  @Public()
  @StrictThrottle()
  @HttpCode(200)
  async signIn(
    @Body() dto: SignInDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<OtpSentDto> {
    return this.startOtp(res, await this.auth.signIn(dto));
  }

  @Post('resend-otp')
  @Public()
  @StrictThrottle()
  @HttpCode(200)
  async resendOtp(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<OtpSentDto> {
    const sent = await this.auth.resendCode(readCookie(req, OTP_COOKIE));
    return this.startOtp(res, sent);
  }

  @Post('verify-otp')
  @Public()
  @StrictThrottle()
  @HttpCode(204)
  async verifyOtp(
    @Body() dto: VerifyOtpDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    const tokens = await this.auth.verifyCode(
      readCookie(req, OTP_COOKIE),
      dto.otp,
    );
    this.setSession(res, tokens);
    clearCookies(res, OTP_COOKIE);
  }

  @Post('refresh')
  @Public()
  @HttpCode(204)
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    this.setSession(
      res,
      await this.auth.refresh(readCookie(req, REFRESH_COOKIE)),
    );
  }

  /** Public so that signing out still works after the access token expires. */
  @Post('sign-out')
  @Public()
  @HttpCode(204)
  async signOut(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.auth.signOut(readCookie(req, REFRESH_COOKIE));
    clearCookies(res, ACCESS_COOKIE, REFRESH_COOKIE, OTP_COOKIE);
  }

  /** Always succeeds, whether or not the account exists. */
  @Post('forgot-password')
  @Public()
  @StrictThrottle()
  @HttpCode(204)
  forgotPassword(@Body() dto: ForgotPasswordDto): void {
    this.passwords.requestReset(dto.email);
  }

  /** Completes an emailed invite or reset link. */
  @Post('set-password')
  @Public()
  @StrictThrottle()
  @HttpCode(204)
  setPassword(@Body() dto: SetPasswordDto): Promise<void> {
    return this.passwords.setPassword(dto);
  }

  @Post('change-password')
  @SignedIn()
  @StrictThrottle()
  @HttpCode(204)
  changePassword(
    @CurrentUser() user: AuthUser,
    @Body() dto: ChangePasswordDto,
  ): Promise<void> {
    return this.passwords.changePassword(user, dto);
  }

  @Get('me')
  @SignedIn()
  getMe(@CurrentUser() user: AuthUser): Promise<MeDto> {
    return this.auth.getMe(user);
  }

  @Put('me')
  @SignedIn()
  updateMe(
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateMeDto,
  ): Promise<MeDto> {
    return this.auth.updateMe(user, dto);
  }

  @Get('sessions')
  @SignedIn()
  listSessions(
    @CurrentUser() user: AuthUser,
    @Query() query: SessionQueryDto,
  ): Promise<SessionPageDto> {
    return this.auth.listSessions(user, query);
  }

  @Delete('sessions/:id')
  @SignedIn()
  @HttpCode(204)
  revokeSession(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.auth.revokeSession(user, id);
  }

  private startOtp(
    res: Response,
    { otpToken, ...sent }: OtpSentDto & { otpToken: string },
  ): OtpSentDto {
    setCookie(res, OTP_COOKIE, otpToken);
    return sent;
  }

  private setSession(res: Response, tokens: SessionTokens): void {
    setCookie(res, ACCESS_COOKIE, tokens.accessToken);
    if (tokens.refreshToken) {
      setCookie(res, REFRESH_COOKIE, tokens.refreshToken);
    }
  }
}
