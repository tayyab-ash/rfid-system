jest.mock('../config/env.config', () => ({
  ENV: {
    JWT_ACCESS_SECRET: 'test-access-secret',
    JWT_REFRESH_SECRET: 'test-refresh-secret',
    OTP_HMAC_SECRET: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
  },
}));

jest.mock('../config/mail-client', () => ({
  sendOTPEmail: jest.fn(),
}));

jest.mock('argon2', () => ({
  verify: jest.fn(),
}));

jest.mock('bcrypt', () => ({
  hash: jest.fn(),
  compare: jest.fn(),
}));

import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service';
import { IAuthJwtPayload } from './entities/auth.entity';
import { PrismaService } from '../prisma/prisma.service';
import { sendOTPEmail } from '../config/mail-client';
import { UnauthorizedException } from '@nestjs/common';
import { createHmac } from 'node:crypto';

/** Must match `OTP_HMAC_SECRET` in the `env.config` jest mock above. */
const TEST_OTP_HMAC_SECRET = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';

describe('AuthService', () => {
  let service: AuthService;

  const prismaMock = {
    user: {
      findUnique: jest.fn(),
    },
    otpChallenge: {
      updateMany: jest.fn(),
      create: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
    },
    authSession: {
      create: jest.fn(),
      findFirst: jest.fn(),
      updateMany: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  const jwtServiceMock = {
    signAsync: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    prismaMock.$transaction.mockImplementation(async (operations) =>
      Promise.all(operations),
    );

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: PrismaService,
          useValue: prismaMock,
        },
        {
          provide: JwtService,
          useValue: jwtServiceMock,
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('returns an OTP challenge token instead of login tokens', async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      id: 'user-1',
      email: 'user@example.com',
      firstName: 'Test',
      lastName: 'User',
      passwordHash: 'stored-hash',
    });
    (argon2.verify as jest.Mock).mockResolvedValue(true);
    (sendOTPEmail as jest.Mock).mockResolvedValue({ success: true });
    prismaMock.otpChallenge.updateMany.mockResolvedValue({ count: 0 });
    prismaMock.otpChallenge.create.mockResolvedValue({ id: 'challenge-1' });
    jwtServiceMock.signAsync.mockResolvedValue('otp-token');

    const result = await service.sendOTP({
      email: 'user@example.com',
      password: 'password123',
    });

    expect(result.success).toBe(true);
    expect(result.otpToken).toBe('otp-token');
    expect(jwtServiceMock.signAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-1',
        type: 'otp',
      }),
      expect.objectContaining({ expiresIn: '10m' }),
    );
    expect(sendOTPEmail).toHaveBeenCalledWith(
      'user@example.com',
      'Test User',
      expect.stringMatching(/^\d{6}$/),
    );
    const otpPlain = (sendOTPEmail as jest.Mock).mock.calls[0][2] as string;
    const expectedOtpHash = createHmac('sha256', TEST_OTP_HMAC_SECRET)
      .update(otpPlain, 'utf8')
      .digest('hex');
    expect(prismaMock.otpChallenge.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: 'user-1',
          otpHash: expectedOtpHash,
        }),
      }),
    );
  });

  it('rejects OTP verification when the email does not match the token user', async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      id: 'user-1',
      email: 'user@example.com',
    });

    const otpPayload: IAuthJwtPayload = {
      userId: 'user-1',
      type: 'otp',
      requestId: 'req-1',
    };
    await expect(
      service.verifyOTP(
        { email: 'other@example.com', otp: '123456' },
        otpPayload,
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(prismaMock.otpChallenge.findFirst).not.toHaveBeenCalled();
  });

  it('compares the submitted OTP against the stored HMAC before issuing login tokens', async () => {
    const otpHashHex = createHmac('sha256', TEST_OTP_HMAC_SECRET)
      .update('123456', 'utf8')
      .digest('hex');

    prismaMock.user.findUnique.mockResolvedValue({
      id: 'user-1',
      email: 'user@example.com',
    });
    prismaMock.otpChallenge.findFirst.mockResolvedValue({
      id: 'challenge-1',
      userId: 'user-1',
      otpHash: otpHashHex,
      verifiedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      createdAt: new Date(),
    });
    prismaMock.otpChallenge.update.mockResolvedValue({ id: 'challenge-1' });
    prismaMock.authSession.create.mockResolvedValue({ id: 'session-1' });
    jwtServiceMock.signAsync
      .mockResolvedValueOnce('access-token')
      .mockResolvedValueOnce('refresh-token');
    (bcrypt.hash as jest.Mock).mockResolvedValue('refresh-token-hash');

    const otpPayload: IAuthJwtPayload = {
      userId: 'user-1',
      type: 'otp',
      requestId: 'challenge-1',
    };
    const result = await service.verifyOTP(
      { email: 'user@example.com', otp: '123456' },
      otpPayload,
    );

    expect(prismaMock.authSession.create).toHaveBeenCalled();
    const createArg = prismaMock.authSession.create.mock.calls[0][0];
    const sessionId = createArg.data.id as string;
    expect(result).toEqual({
      success: true,
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
    });
    expect(jwtServiceMock.signAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-1',
        type: 'access',
        sid: sessionId,
      }),
      expect.any(Object),
    );
    expect(jwtServiceMock.signAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-1',
        type: 'refresh',
        sid: sessionId,
      }),
      expect.any(Object),
    );
  });

  it('rotates refresh token when session and bcrypt verify succeed', async () => {
    prismaMock.authSession.findFirst.mockResolvedValue({
      id: 'sess-1',
      userId: 'user-1',
      refreshTokenHash: 'stored-refresh-hash',
      revokedAt: null,
      expiresAt: new Date(Date.now() + 86_400_000),
    });
    (bcrypt.compare as jest.Mock).mockResolvedValue(true);
    prismaMock.user.findUnique.mockResolvedValue({
      id: 'user-1',
      email: 'u@example.com',
      firstName: 'A',
      lastName: 'B',
      username: 'ab',
      phone: '1',
      isActive: true,
      passwordHash: 'h',
      lastLoginAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    jwtServiceMock.signAsync
      .mockResolvedValueOnce('new-access')
      .mockResolvedValueOnce('new-refresh');
    (bcrypt.hash as jest.Mock).mockResolvedValue('new-refresh-hash');
    prismaMock.authSession.updateMany.mockResolvedValue({ count: 1 });

    const result = await service.refreshTokens('raw-refresh-jwt', {
      userId: 'user-1',
      type: 'refresh',
      sid: 'sess-1',
    });

    expect(result).toEqual({
      accessToken: 'new-access',
      refreshToken: 'new-refresh',
    });
    expect(bcrypt.compare).toHaveBeenCalledWith(
      'raw-refresh-jwt',
      'stored-refresh-hash',
    );
    expect(prismaMock.authSession.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: 'sess-1',
          refreshTokenHash: 'stored-refresh-hash',
        }),
        data: expect.objectContaining({
          refreshTokenHash: 'new-refresh-hash',
        }),
      }),
    );
  });
});
