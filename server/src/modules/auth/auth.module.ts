import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuthTokens } from './auth-tokens';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { PasswordsService } from './passwords.service';
import { SettingsModule } from '../settings/settings.module';
import { UserLoader } from './user-loader';

@Module({
  imports: [JwtModule.register({}), SettingsModule],
  controllers: [AuthController],
  providers: [AuthService, AuthTokens, PasswordsService, UserLoader],
  exports: [AuthTokens, PasswordsService, UserLoader],
})
export class AuthModule {}
