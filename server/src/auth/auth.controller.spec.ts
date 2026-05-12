import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuthGuard } from '../guards/auth.guard';
import { OtpGuard } from '../guards/otp.guard';
import { RefreshGuard } from '../guards/refresh.guard';

jest.mock('../config/env.config', () => ({
  ENV: {
    JWT_ACCESS_SECRET: 'test-access-secret',
    JWT_REFRESH_SECRET: 'test-refresh-secret',
  },
}));

jest.mock('./auth.service', () => ({
  AuthService: class AuthService {},
}));

describe('AuthController', () => {
  let controller: AuthController;

  const authServiceMock = {
    sendOTP: jest.fn(),
    verifyOTP: jest.fn(),
    refreshTokens: jest.fn(),
    getMe: jest.fn(),
    logout: jest.fn(),
  };

  const prismaMock = {
    authSession: {
      findFirst: jest.fn().mockResolvedValue({ id: 'sess-1' }),
      update: jest.fn().mockResolvedValue({}),
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        {
          provide: AuthService,
          useValue: authServiceMock,
        },
        {
          provide: JwtService,
          useValue: {
            verifyAsync: jest.fn(),
          },
        },
        { provide: PrismaService, useValue: prismaMock },
        AuthGuard,
        OtpGuard,
        RefreshGuard,
      ],
    }).compile();

    controller = module.get<AuthController>(AuthController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
