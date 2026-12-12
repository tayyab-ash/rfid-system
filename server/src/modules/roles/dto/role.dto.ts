import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayUnique,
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

  /** "person.read" for everyone, "person.read:<person type id>" for one type. */
  @IsString({ each: true })
  @ArrayUnique()
  @ArrayMaxSize(1000)
  permissions: string[];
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
  @ApiProperty({ enum: ALL_PERMISSIONS })
  key: Permission;
  label: string;
}

export class PermissionGroupDto {
  title: string;
  /** Whether these can be given for single person types. */
  byPersonType: boolean;
  permissions: PermissionDto[];
}

export class PersonTypeRefDto {
  id: string;
  pluralName: string;
}

export class RoleListDto {
  roles: RoleDto[];
  /** Every permission that exists, for drawing the matrix. */
  groups: PermissionGroupDto[];
  /** What `byPersonType` permissions can be limited to. */
  personTypes: PersonTypeRefDto[];
}
