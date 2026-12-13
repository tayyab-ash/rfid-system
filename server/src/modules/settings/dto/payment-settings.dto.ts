import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { Trim } from '../../../common/transforms';

/** Printed on payment vouchers. */
export class PaymentSettingsDto {
  /** Written before amounts, such as "Rs." or "USD". */
  @Trim()
  @IsString()
  @IsNotEmpty({ message: 'Enter a currency' })
  @MaxLength(10)
  currency: string;

  @Trim()
  @IsString()
  @MaxLength(100)
  bankName: string;

  @Trim()
  @IsString()
  @MaxLength(100)
  accountTitle: string;

  @Trim()
  @IsString()
  @MaxLength(50)
  accountNumber: string;

  @Trim()
  @IsString()
  @MaxLength(50)
  iban: string;

  /** Null uses the oldest voucher design. */
  @IsUUID()
  @IsOptional()
  voucherDesignId: string | null;
}
