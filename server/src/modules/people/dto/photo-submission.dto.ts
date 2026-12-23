import { IsNotEmpty, IsString, IsUUID, MaxLength } from 'class-validator';
import { Trim } from '../../../common/transforms';
import { CardPersonDto } from '../../cards/dto/card.dto';

export class PhotoSubmissionDto {
  person: CardPersonDto;
  typeName: string;
  /** Of the new photo. Sent back with the decision. */
  version: string;
  createdAt: Date;
}

export class PhotoSubmissionPageDto {
  items: PhotoSubmissionDto[];
  total: number;
}

/** Names the photo that was looked at, in case another one just came in. */
export class ApprovePhotoDto {
  @IsUUID()
  version: string;
}

export class RefusePhotoDto extends ApprovePhotoDto {
  /** Sent to the cardholder. */
  @Trim()
  @IsString()
  @IsNotEmpty({ message: 'Say what is wrong with the photo' })
  @MaxLength(300)
  reason: string;
}
