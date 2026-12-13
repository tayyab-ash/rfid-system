import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { PageQueryDto } from '../../../common/pagination';
import { Trim, TrimLowerCase, TrimToNull } from '../../../common/transforms';

export class SignInDto {
  @TrimLowerCase()
  @IsEmail({}, { message: 'Enter a valid email address' })
  email: string;

  @IsString()
  @IsNotEmpty({ message: 'Enter your password' })
  @MaxLength(200)
  password: string;
}

export class ForgotPasswordDto {
  @TrimLowerCase()
  @IsEmail({}, { message: 'Enter a valid email address' })
  email: string;
}

const IsNewPassword = (): PropertyDecorator => (target, property) => {
  IsString()(target, property);
  MinLength(12, { message: 'Use at least 12 characters' })(target, property);
  MaxLength(200)(target, property);
};

export class SetPasswordDto {
  @IsString()
  @MaxLength(100)
  token: string;

  @IsNewPassword()
  password: string;
}

export class ChangePasswordDto {
  @IsString()
  @MaxLength(200)
  currentPassword: string;

  @IsNewPassword()
  newPassword: string;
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
  /**
   * Everything this user may do: "person.read" for everyone, or
   * "person.read:<person type id>" for one person type.
   */
  permissions: string[];
}

/** What people may change about themselves. Email and roles are not here. */
export class UpdateMeDto {
  @Trim()
  @IsString()
  @IsNotEmpty({ message: 'Enter a first name' })
  @MaxLength(60)
  firstName: string;

  @Trim()
  @IsString()
  @IsNotEmpty({ message: 'Enter a last name' })
  @MaxLength(60)
  lastName: string;

  @TrimToNull()
  @IsString()
  @MaxLength(30)
  @IsOptional()
  phone?: string | null;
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
