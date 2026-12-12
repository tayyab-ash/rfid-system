import {
  ArrayUnique,
  IsIn,
  IsNotEmpty,
  IsString,
  MaxLength,
} from 'class-validator';
import { ALL_PERMISSIONS } from '../../../common/permissions';
import type { Permission } from '../../../common/permissions';
import { Trim } from '../../../common/transforms';

export class SaveRoleDto {
  @Trim()
  @IsString()
  @IsNotEmpty({ message: 'Enter a name' })
  @MaxLength(60)
  name: string;

  @Trim()
  @IsString()
  @MaxLength(300)
  description: string;

  @IsIn(ALL_PERMISSIONS, { each: true })
  @ArrayUnique()
  permissions: Permission[];
}

export class RoleDto {
  id: string;
  name: string;
  description: string;
  /** Has every permission and cannot be edited. */
  isSuper: boolean;
  permissions: string[];
  userCount: number;
}

export class PermissionDto {
  key: string;
  label: string;
}

export class PermissionGroupDto {
  title: string;
  permissions: PermissionDto[];
}

export class RoleListDto {
  roles: RoleDto[];
  /** Every permission that exists, for drawing the matrix. */
  groups: PermissionGroupDto[];
}
