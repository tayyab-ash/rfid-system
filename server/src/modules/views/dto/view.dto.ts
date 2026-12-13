import { IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';
import { Trim } from '../../../common/transforms';

export class SaveViewDto {
  /** The table as the client calls it, such as "cards". */
  @Matches(/^[a-z0-9-]{1,100}$/)
  table: string;

  @Trim()
  @IsString()
  @IsNotEmpty({ message: 'Enter a name' })
  @MaxLength(60)
  name: string;

  /** The part of the address after "?". */
  @IsString()
  @MaxLength(2000)
  query: string;
}

export class ViewDto extends SaveViewDto {
  id: string;
}
