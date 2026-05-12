import {
  Controller,
  Post,
  Body,
  Get,
  UseGuards,
  Req,
  Res,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import { SendOtpDto } from './dto/send-otp.dto';
import { AuthEntity, IAuthJwtPayload } from './entities/auth.entity';
import { ApiBody, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '../guards/auth.guard';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import { OtpGuard } from '../guards/otp.guard';
import { RefreshGuard, REFRESH_TOKEN_RAW_KEY } from '../guards/refresh.guard';
import type { Request, Response } from 'express';
import { Throttle } from '@nestjs/throttler';
import {
  setAuthCookies,
  clearAuthCookies,
  setOtpCookie,
  clearOtpCookie,
} from './auth-cookies';
import { ENV } from '../config/env.config';

@ApiTags('auth')
@Controller('auth')
@Throttle({
  default: {
    limit: ENV.AUTH_RATE_LIMIT_LIMIT,
    ttl: ENV.AUTH_RATE_LIMIT_TTL_MS,
  },
})
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('send-otp')
  @ApiOperation({ summary: 'Send OTP' })
  @ApiResponse({
    status: 200,
    description: 'OTP sent successfully',
  })
  @ApiResponse({ status: 400, description: 'Bad request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 500, description: 'Internal server error' })
  @ApiBody({ type: SendOtpDto, description: 'Send OTP data' })
  async sendOTP(
    @Body() sendOtpDto: SendOtpDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ success: boolean; otpToken: string }> {
    const result = await this.authService.sendOTP(sendOtpDto);
    setOtpCookie(res, result.otpToken);
    return result;
  }

  @Post('verify-otp')
  @UseGuards(OtpGuard)
  @ApiOperation({ summary: 'Verify OTP' })
  @ApiResponse({
    status: 200,
    description: 'OTP verified successfully',
  })
  @ApiResponse({ status: 400, description: 'Bad request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 500, description: 'Internal server error' })
  @ApiBody({ type: VerifyOtpDto, description: 'Verify OTP data' })
  async verifyOTP(
    @Body() verifyOtpDto: VerifyOtpDto,
    @Req() req: Request & { user: IAuthJwtPayload },
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ success: boolean; accessToken: string; refreshToken: string }> {
    const result = await this.authService.verifyOTP(verifyOtpDto, req.user, {
      userAgent:
        typeof req.headers['user-agent'] === 'string'
          ? req.headers['user-agent']
          : undefined,
      ipAddress: req.ip ?? undefined,
    });
    setAuthCookies(res, result.accessToken, result.refreshToken);
    clearOtpCookie(res);
    return result;
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @UseGuards(RefreshGuard)
  @ApiOperation({
    summary: 'Rotate refresh token and issue new access + refresh tokens',
  })
  @ApiResponse({ status: 200, description: 'New tokens issued' })
  @ApiResponse({ status: 401, description: 'Invalid or reused refresh token' })
  async refresh(
    @Req() req: Request & { user: IAuthJwtPayload },
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ accessToken: string; refreshToken: string }> {
    const raw = req[REFRESH_TOKEN_RAW_KEY] as string;
    const result = await this.authService.refreshTokens(raw, req.user);
    setAuthCookies(res, result.accessToken, result.refreshToken);
    return result;
  }

  @Get('me')
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Get user information' })
  @ApiResponse({
    status: 200,
    description: 'User information',
    type: AuthEntity,
  })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 500, description: 'Internal server error' })
  async getMe(
    @Req() req: Request & { user: IAuthJwtPayload },
  ): Promise<AuthEntity> {
    return this.authService.getMe(req.user.userId);
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Invalidate server session' })
  @ApiResponse({ status: 200, description: 'Session ended' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async logout(
    @Req() req: Request & { user: IAuthJwtPayload },
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ success: boolean }> {
    if (req.user.sid) {
      await this.authService.logout(req.user.sid, req.user.userId);
    }
    clearAuthCookies(res);
    clearOtpCookie(res);
    return { success: true };
  }
}
