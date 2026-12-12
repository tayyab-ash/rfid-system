import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { PageQueryDto } from '../../../common/pagination';

export class SignInDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail({}, { message: 'Enter a valid email address' })
  email: string;

  @IsString()
  @IsNotEmpty({ message: 'Enter your password' })
  @MaxLength(200)
  password: string;
}

export class VerifyOtpDto {
  @Matches(/^\d{6}$/, { message: 'Enter the 6-digit code' })
  otp: string;
}

export class OtpSentDto {
  /** Masked address the code was sent to, such as "a***@example.com". */
  destination: string;
  expiresAt: Date;
  /** Earliest time another code can be requested. */
  resendAt: Date;
}

export class MeDto {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  lastLoginAt: Date | null;
}

export class SessionQueryDto extends PageQueryDto {
  @IsIn(['createdAt', 'rotatedAt'])
  @IsOptional()
  sort: 'createdAt' | 'rotatedAt' = 'rotatedAt';
}

export class SessionDto {
  id: string;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: Date;
  lastActiveAt: Date;
  isCurrent: boolean;
}

export class SessionPageDto {
  items: SessionDto[];
  total: number;
}
