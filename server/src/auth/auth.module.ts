import { Module } from '@nestjs/common';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { JwtModule } from '@nestjs/jwt';
import { ENV } from '../config/env.config';
import { AuthGuard } from '../guards/auth.guard';
import { OtpGuard } from '../guards/otp.guard';
import { RefreshGuard } from '../guards/refresh.guard';

@Module({
  controllers: [AuthController],
  imports: [
    PrismaModule,
    JwtModule.registerAsync({
      useFactory: () => ({
        secret: ENV.JWT_ACCESS_SECRET,
        signOptions: { expiresIn: '15m' },
      }),
    }),
  ],
  providers: [AuthService, AuthGuard, OtpGuard, RefreshGuard],
})
export class AuthModule {}
