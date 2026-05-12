import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { SendOtpDto } from './dto/send-otp.dto';
import { AuthEntity, IAuthJwtPayload } from './entities/auth.entity';
import { PrismaService } from '../prisma/prisma.service';
import * as argon2 from 'argon2';
import { User } from 'generated/prisma/client';
import { JwtService } from '@nestjs/jwt';
import { ENV } from '../config/env.config';
import { sendOTPEmail } from '../config/mail-client';
import * as bcrypt from 'bcrypt';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import {
  createHmac,
  randomInt,
  randomUUID,
  timingSafeEqual,
} from 'node:crypto';

const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
/** Same message whether the email exists or the password is wrong (avoid account enumeration). */
const SEND_OTP_REJECTED = 'Invalid email or password';
const OTP_TOKEN_TTL = '10m'; // 10 minutes
const AUTH_SESSION_MS = 7 * 24 * 60 * 60 * 1000;

export type VerifyOtpClientContext = {
  userAgent?: string | null;
  ipAddress?: string | null;
};

function hashOtp(plainOtp: string): string {
  return createHmac('sha256', ENV.OTP_HMAC_SECRET)
    .update(plainOtp, 'utf8')
    .digest('hex');
}

function verifyOtpHmac(plainOtp: string, storedHashHex: string): boolean {
  let expected: Buffer;
  let stored: Buffer;
  try {
    expected = Buffer.from(hashOtp(plainOtp), 'hex');
    stored = Buffer.from(storedHashHex, 'hex');
  } catch {
    return false;
  }
  if (expected.length !== stored.length) {
    return false;
  }
  return timingSafeEqual(expected, stored);
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}
  async generateToken(
    user: User,
    sessionId: string,
  ): Promise<{ accessToken: string; refreshToken: string }> {
    const accessToken = await this.jwtService.signAsync(
      {
        userId: user.id,
        type: 'access',
        sid: sessionId,
      } satisfies IAuthJwtPayload,
      { secret: ENV.JWT_ACCESS_SECRET, expiresIn: '15m' },
    );
    const refreshToken = await this.jwtService.signAsync(
      {
        userId: user.id,
        type: 'refresh',
        sid: sessionId,
      } satisfies IAuthJwtPayload,
      {
        secret: ENV.JWT_REFRESH_SECRET,
        expiresIn: '7d',
      },
    );
    return { accessToken, refreshToken };
  }

  async generateOtpToken(user: User, requestId: string): Promise<string> {
    return this.jwtService.signAsync(
      {
        userId: user.id,
        type: 'otp',
        requestId,
      } satisfies IAuthJwtPayload,
      { secret: ENV.JWT_OTP_SECRET, expiresIn: OTP_TOKEN_TTL },
    );
  }

  async sendOTP(
    sendOtpDto: SendOtpDto,
  ): Promise<{ success: boolean; otpToken: string }> {
    const user = await this.prisma.user.findUnique({
      where: { email: sendOtpDto.email },
    });
    if (!user) {
      throw new UnauthorizedException(SEND_OTP_REJECTED);
    }
    const isPasswordValid = await argon2.verify(
      user.passwordHash,
      sendOtpDto.password,
    );
    if (!isPasswordValid) {
      throw new UnauthorizedException(SEND_OTP_REJECTED);
    }

    const otp = randomInt(0, 1_000_000).toString().padStart(6, '0');

    const { success } = await sendOTPEmail(
      user.email,
      user.firstName + ' ' + user.lastName,
      otp,
    );
    if (!success) {
      throw new BadRequestException('Failed to send OTP email');
    }

    const otpHash = hashOtp(otp);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + OTP_TTL_MS);
    const requestId = randomUUID();

    await this.prisma.$transaction([
      this.prisma.otpChallenge.updateMany({
        where: {
          userId: user.id,
          verifiedAt: null,
          expiresAt: { gt: now },
        },
        data: { expiresAt: now },
      }),
      this.prisma.otpChallenge.create({
        data: {
          id: requestId,
          userId: user.id,
          otpHash,
          expiresAt,
          verifiedAt: null,
          attemptCount: 0,
          destination: 'email',
        },
      }),
    ]);

    const otpToken = await this.generateOtpToken(user, requestId);

    return { success, otpToken };
  }

  async verifyOTP(
    verifyOtpDto: VerifyOtpDto,
    otpPayload: IAuthJwtPayload,
    client?: VerifyOtpClientContext,
  ): Promise<{
    success: boolean;
    accessToken: string;
    refreshToken: string;
  }> {
    if (otpPayload.type !== 'otp' || !otpPayload.requestId) {
      throw new UnauthorizedException();
    }

    const user = await this.prisma.user.findUnique({
      where: { id: otpPayload.userId },
    });
    if (!user) {
      throw new UnauthorizedException('User not found');
    }
    if (user.email !== verifyOtpDto.email) {
      throw new UnauthorizedException('OTP is not valid for this email');
    }

    const otpChallenge = await this.prisma.otpChallenge.findFirst({
      where: {
        id: otpPayload.requestId,
        userId: user.id,
        verifiedAt: null,
      },
    });
    if (!otpChallenge) {
      throw new UnauthorizedException('Invalid OTP');
    }
    if (otpChallenge.expiresAt < new Date()) {
      throw new UnauthorizedException('OTP expired');
    }
    if (otpChallenge.verifiedAt) {
      throw new UnauthorizedException('OTP already verified');
    }
    if (otpChallenge.attemptCount >= 5) {
      throw new UnauthorizedException(
        'OTP attempt limit reached, please try again later',
      );
    }

    const isOtpValid = verifyOtpHmac(verifyOtpDto.otp, otpChallenge.otpHash);
    if (!isOtpValid) {
      await this.prisma.otpChallenge.update({
        where: { id: otpChallenge.id },
        data: {
          attemptCount: { increment: 1 },
        },
      });
      throw new UnauthorizedException('Invalid OTP');
    }

    await this.prisma.otpChallenge.update({
      where: { id: otpChallenge.id },
      data: { verifiedAt: new Date() },
    });

    const sessionId = randomUUID();
    const { accessToken, refreshToken } = await this.generateToken(
      user,
      sessionId,
    );
    const refreshTokenHash = await bcrypt.hash(refreshToken, 10);
    const expiresAt = new Date(Date.now() + AUTH_SESSION_MS);

    await this.prisma.authSession.create({
      data: {
        id: sessionId,
        userId: user.id,
        refreshTokenHash,
        expiresAt,
        userAgent: client?.userAgent ?? undefined,
        ipAddress: client?.ipAddress ?? undefined,
      },
    });

    return { success: true, accessToken, refreshToken };
  }

  async logout(sessionId: string, userId: string): Promise<void> {
    await this.prisma.authSession.updateMany({
      where: { id: sessionId, userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async refreshTokens(
    refreshTokenRaw: string,
    payload: IAuthJwtPayload,
  ): Promise<{ accessToken: string; refreshToken: string }> {
    const sessionId = payload.sid;
    if (!sessionId) {
      throw new UnauthorizedException();
    }

    const session = await this.prisma.authSession.findFirst({
      where: {
        id: sessionId,
        userId: payload.userId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
    });
    if (!session) {
      throw new UnauthorizedException();
    }

    const refreshOk = await bcrypt.compare(
      refreshTokenRaw,
      session.refreshTokenHash,
    );
    if (!refreshOk) {
      await this.prisma.authSession.updateMany({
        where: {
          id: session.id,
          userId: session.userId,
          revokedAt: null,
        },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException();
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.userId },
    });
    if (!user) {
      throw new UnauthorizedException();
    }

    const { accessToken, refreshToken: newRefreshToken } =
      await this.generateToken(user, session.id);
    const newRefreshHash = await bcrypt.hash(newRefreshToken, 10);
    const expiresAt = new Date(Date.now() + AUTH_SESSION_MS);

    const updated = await this.prisma.authSession.updateMany({
      where: {
        id: session.id,
        userId: session.userId,
        revokedAt: null,
        refreshTokenHash: session.refreshTokenHash,
      },
      data: {
        refreshTokenHash: newRefreshHash,
        expiresAt,
      },
    });

    if (updated.count !== 1) {
      throw new UnauthorizedException();
    }

    return { accessToken, refreshToken: newRefreshToken };
  }

  async getMe(userId: string): Promise<AuthEntity> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      phone: user.phone,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }
}
