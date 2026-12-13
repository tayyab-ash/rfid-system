import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  StreamableFile,
} from '@nestjs/common';
import { Can, CurrentUser, SignedIn } from '../../common/auth-user';
import type { AuthUser } from '../../common/auth-user';
import { Format } from '../../common/export/export.service';
import type { ExportFormat } from '../../common/export/export.service';
import {
  PayVoucherDto,
  VoucherDto,
  VoucherPageDto,
  VoucherQueryDto,
} from './dto/voucher.dto';
import { VouchersService } from './vouchers.service';

@Controller('vouchers')
export class VouchersController {
  constructor(private readonly vouchers: VouchersService) {}

  @Get()
  @Can('payment.manage')
  listVouchers(
    @CurrentUser() actor: AuthUser,
    @Query() query: VoucherQueryDto,
  ): Promise<VoucherPageDto> {
    return this.vouchers.list(actor, query);
  }

  @Get('export/:format')
  @Can('data.export')
  exportVouchers(
    @CurrentUser() actor: AuthUser,
    @Query() query: VoucherQueryDto,
    @Format() format: ExportFormat,
  ): Promise<StreamableFile> {
    return this.vouchers.export(actor, query, format);
  }

  @Post(':id/pay')
  @Can('payment.manage')
  @HttpCode(200)
  payVoucher(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PayVoucherDto,
  ): Promise<VoucherDto> {
    return this.vouchers.pay(actor, id, dto);
  }

  /** Needs card.request or payment.manage, which the service checks. */
  @Get(':id/pdf')
  @SignedIn()
  async downloadVoucher(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<StreamableFile> {
    const { fileName, data } = await this.vouchers.printFile(actor, id);
    return new StreamableFile(data, {
      type: 'application/pdf',
      disposition: `attachment; filename="${fileName}"`,
    });
  }
}
