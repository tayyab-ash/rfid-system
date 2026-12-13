import { IsObject, IsUUID } from 'class-validator';

export class SavePersonDraftDto {
  @IsUUID()
  typeId: string;

  /** The form as it is, unchecked. */
  @IsObject()
  values: Record<string, unknown>;
}

export class PersonDraftDto extends SavePersonDraftDto {
  id: string;
  updatedAt: Date;
}
