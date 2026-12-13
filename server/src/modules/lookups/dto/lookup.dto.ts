import {
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';
import { SearchQueryDto } from '../../../common/pagination';
import { QueryBoolean, Trim, TrimUpperCase } from '../../../common/transforms';

export class LookupQueryDto extends SearchQueryDto {
  @QueryBoolean()
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @IsIn(['name', 'createdAt'])
  @IsOptional()
  sort: 'name' | 'createdAt' = 'name';
}

/** Enough for sessions and program levels, which only have a name. */
export class SaveLookupDto {
  @Trim()
  @IsString()
  @IsNotEmpty({ message: 'Enter a name' })
  @MaxLength(200)
  name: string;

  /** Inactive entries stay on existing records but cannot be chosen anymore. */
  @IsBoolean()
  isActive: boolean;
}

export class SaveDepartmentDto extends SaveLookupDto {
  @TrimUpperCase()
  @IsString()
  @Matches(/^[A-Z0-9][A-Z0-9-]{0,19}$/, {
    message: 'Use up to 20 letters, numbers and hyphens',
  })
  code: string;
}

export class SaveProgramDto extends SaveDepartmentDto {
  @IsUUID(undefined, { message: 'Choose a level' })
  levelId: string;

  /** Programs older than this rule may have none, but each new one has one. */
  @IsUUID(undefined, { message: 'Choose a department' })
  departmentId: string;
}

export class LookupDto {
  id: string;
  name: string;
  isActive: boolean;
}

export class DepartmentDto extends LookupDto {
  code: string;
}

export class ProgramDto extends DepartmentDto {
  levelId: string;
  levelName: string;
  /** Null only for programs added before a department was required. */
  departmentId: string | null;
  departmentName: string | null;
}

export class LookupPageDto {
  items: LookupDto[];
  total: number;
}

export class DepartmentPageDto {
  items: DepartmentDto[];
  total: number;
}

export class ProgramPageDto {
  items: ProgramDto[];
  total: number;
}
