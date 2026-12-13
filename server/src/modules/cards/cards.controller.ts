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
import { CardsService } from './cards.service';
import {
  AssignRfidDto,
  BulkRequestDto,
  BulkRequestResultDto,
  CardDto,
  CardEventDto,
  CardIdsDto,
  CardPageDto,
  CardQueryDto,
  ChangedCountDto,
  CloseCardDto,
  DeliverCardDto,
  OverrideCardDto,
  QueueCountsDto,
  RequestCardDto,
} from './dto/card.dto';

@Controller('cards')
export class CardsController {
  constructor(private readonly cards: CardsService) {}

  @Get()
  @Can('card.read')
  listCards(
    @CurrentUser() actor: AuthUser,
    @Query() query: CardQueryDto,
  ): Promise<CardPageDto> {
    return this.cards.list(actor, query);
  }

  @Post()
  @Can('card.request')
  requestCard(
    @CurrentUser() actor: AuthUser,
    @Body() dto: RequestCardDto,
  ): Promise<CardDto> {
    return this.cards.request(actor, dto);
  }

  /** Needs card.request for each person, which the service checks. */
  @Post('bulk')
  @Can('card.request')
  @HttpCode(200)
  requestCards(
    @CurrentUser() actor: AuthUser,
    @Body() dto: BulkRequestDto,
  ): Promise<BulkRequestResultDto> {
    return this.cards.requestMany(actor, dto);
  }

  @Get('export/:format')
  @Can('data.export')
  exportCards(
    @CurrentUser() actor: AuthUser,
    @Query() query: CardQueryDto,
    @Format() format: ExportFormat,
  ): Promise<StreamableFile> {
    return this.cards.export(actor, query, format);
  }

  /** The numbers in the menu. Counts only what the user may handle. */
  @Get('queues')
  @SignedIn()
  countQueues(@CurrentUser() actor: AuthUser): Promise<QueueCountsDto> {
    return this.cards.countQueues(actor);
  }

  /** One PDF with the chosen cards. Does not change their status. */
  @Post('print-file')
  @Can('card.print')
  @HttpCode(200)
  async downloadPrintFile(
    @CurrentUser() actor: AuthUser,
    @Body() { ids }: CardIdsDto,
  ): Promise<StreamableFile> {
    return new StreamableFile(await this.cards.printFile(actor, ids), {
      type: 'application/pdf',
      disposition: `attachment; filename="cards-${ids.length}.pdf"`,
    });
  }

  @Post('printed')
  @Can('card.print')
  @HttpCode(200)
  markCardsPrinted(
    @CurrentUser() actor: AuthUser,
    @Body() { ids }: CardIdsDto,
  ): Promise<ChangedCountDto> {
    return this.cards.markPrinted(actor, ids);
  }

  @Get(':id')
  @Can('card.read')
  getCard(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<CardDto> {
    return this.cards.get(actor, id);
  }

  @Get(':id/history')
  @Can('card.read')
  getCardHistory(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<CardEventDto[]> {
    return this.cards.history(actor, id);
  }

  @Post(':id/rfid')
  @Can('card.assign')
  @HttpCode(200)
  assignRfid(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignRfidDto,
  ): Promise<CardDto> {
    return this.cards.assign(actor, id, dto);
  }

  @Post(':id/deliver')
  @Can('card.deliver')
  @HttpCode(200)
  deliverCard(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DeliverCardDto,
  ): Promise<CardDto> {
    return this.cards.deliver(actor, id, dto);
  }

  @Post(':id/lost')
  @Can('card.request')
  @HttpCode(200)
  reportCardLost(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CloseCardDto,
  ): Promise<CardDto> {
    return this.cards.reportLost(actor, id, dto);
  }

  @Post(':id/cancel')
  @Can('card.request')
  @HttpCode(200)
  cancelCard(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CloseCardDto,
  ): Promise<CardDto> {
    return this.cards.cancel(actor, id, dto);
  }

  @Post(':id/status')
  @Can('card.override')
  @HttpCode(200)
  overrideCardStatus(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: OverrideCardDto,
  ): Promise<CardDto> {
    return this.cards.override(actor, id, dto);
  }
}
