import {
  ArrayUnique,
  IsBoolean,
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { SearchQueryDto } from '../../../common/pagination';
import { Trim, TrimLowerCase, TrimToNull } from '../../../common/transforms';

export const USER_STATUSES = ['active', 'invited', 'disabled'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export class UserQueryDto extends SearchQueryDto {
  @IsIn(USER_STATUSES)
  @IsOptional()
  status?: UserStatus;

  @IsUUID()
  @IsOptional()
  roleId?: string;

  @IsIn(['firstName', 'email', 'lastLoginAt', 'createdAt'])
  @IsOptional()
  sort: 'firstName' | 'email' | 'lastLoginAt' | 'createdAt' = 'createdAt';
}

export class SaveUserDto {
  @TrimLowerCase()
  @IsEmail({}, { message: 'Enter a valid email address' })
  @MaxLength(200)
  email: string;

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

  @IsUUID(undefined, { each: true })
  @ArrayUnique()
  roleIds: string[];
}

export class SetUserActiveDto {
  @IsBoolean()
  isActive: boolean;
}

export class RoleRefDto {
  id: string;
  name: string;
}

export class UserDto {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  status: UserStatus;
  lastLoginAt: Date | null;
  createdAt: Date;
  roles: RoleRefDto[];
  /** False when this person has more access than the one asking. */
  canManage: boolean;
}

export class UserPageDto {
  items: UserDto[];
  total: number;
}

export class InvitedUserDto {
  user: UserDto;
  /** False when the account was created but its email could not be sent. */
  emailSent: boolean;
}
