import { IsIn, IsOptional, IsUUID } from 'class-validator';
import { SearchQueryDto } from '../../../common/pagination';
import { CardPersonDto } from '../../cards/dto/card.dto';

export const PRESENCE_SORTS = ['enteredAt', 'fullName'] as const;

export class PresenceQueryDto extends SearchQueryDto {
  @IsUUID()
  @IsOptional()
  typeId?: string;

  @IsUUID()
  @IsOptional()
  departmentId?: string;

  @IsIn(PRESENCE_SORTS)
  @IsOptional()
  sort: (typeof PRESENCE_SORTS)[number] = 'enteredAt';
}

/** Someone who is inside. */
export class PresenceDto {
  /** Of the person. */
  id: string;
  person: CardPersonDto;
  typeName: string;
  phone: string | null;
  enteredAt: Date;
  /** The reader, or null when they came in past the gate screen. */
  deviceName: string | null;
}

export class PresencePageDto {
  items: PresenceDto[];
  total: number;
}

export class RollCallDto {
  /** Everyone inside whom the user may see, by department and name. */
  people: PresenceDto[];
  /** False when people of other types are inside as well, or may be. */
  isComplete: boolean;
  createdAt: Date;
}

export class PersonPresenceDto {
  /** Null when they are not inside. */
  enteredAt: Date | null;
  lastLeftAt: Date | null;
}
