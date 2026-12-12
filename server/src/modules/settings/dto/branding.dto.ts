import { IsHexColor, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { Trim, TrimLowerCase } from '../../../common/transforms';

export class SaveBrandingDto {
  @Trim()
  @IsString()
  @IsNotEmpty({ message: 'Enter a name' })
  @MaxLength(80)
  name: string;

  /** Main color as #rrggbb. The client adjusts its lightness for contrast. */
  @TrimLowerCase()
  @IsHexColor()
  color: string;
}

export class BrandingDto extends SaveBrandingDto {
  /** Changes with every upload, so browsers can cache the logo. Null: no logo. */
  logoVersion: string | null;
}
