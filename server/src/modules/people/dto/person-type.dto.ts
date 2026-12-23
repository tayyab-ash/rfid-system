import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Trim } from '../../../common/transforms';
import {
  CUSTOM_FIELD_TYPES,
  FIELD_USES,
  PERSON_FIELD_KEYS,
} from '../person-fields';
import type { CustomField, FieldUse, PersonField } from '../person-fields';

export class FieldSettingDto {
  @IsIn(PERSON_FIELD_KEYS)
  field: PersonField;

  @IsIn(FIELD_USES)
  use: FieldUse;

  @Trim()
  @IsString()
  @IsNotEmpty({ message: 'Enter a name' })
  @MaxLength(60)
  label: string;

  /** Layout of a number, with # for each digit: "#####-#######-#". */
  @Matches(/^[\s\-/.]*#[#\s\-/.]{0,38}$/, {
    message: 'Use # for each digit, with spaces or - / . between them',
  })
  @IsOptional()
  mask?: string | null;
}

export class CustomFieldDto {
  @Matches(/^[a-z][a-z0-9_]{0,39}$/, {
    message: 'Use lower-case letters, numbers and _',
  })
  key: string;

  @Trim()
  @IsString()
  @IsNotEmpty({ message: 'Enter a name' })
  @MaxLength(60)
  label: string;

  @IsIn(CUSTOM_FIELD_TYPES)
  type: CustomField['type'];

  @IsBoolean()
  required: boolean;

  /** The choices when type is "choice". */
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  @ArrayUnique()
  @ArrayMaxSize(100)
  options: string[];
}

export class SavePersonTypeDto {
  /** One of them, such as "Student". */
  @Trim()
  @IsString()
  @IsNotEmpty({ message: 'Enter a name' })
  @MaxLength(40)
  name: string;

  /** Several of them, such as "Students". */
  @Trim()
  @IsString()
  @IsNotEmpty({ message: 'Enter the plural' })
  @MaxLength(40)
  pluralName: string;

  @IsBoolean()
  isActive: boolean;

  /** Whether they can sign in to the self-service portal. */
  @IsBoolean()
  hasPortal: boolean;

  /** In the order they appear in forms. Fields left out are hidden. */
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => FieldSettingDto)
  @ArrayUnique((setting: FieldSettingDto) => setting.field)
  fields: FieldSettingDto[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CustomFieldDto)
  @ArrayUnique((field: CustomFieldDto) => field.key)
  @ArrayMaxSize(30)
  customFields: CustomFieldDto[];
}

export class PersonTypeDto extends SavePersonTypeDto {
  id: string;
  /** Used in web addresses, such as "students". Never changes. */
  key: string;
}
