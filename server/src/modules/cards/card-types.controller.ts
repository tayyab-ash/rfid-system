import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
} from '@nestjs/common';
import { Can, SignedIn } from '../../common/auth-user';
import { CardTypesService } from './card-types.service';
import { CardTypeDto, SaveCardTypeDto } from './dto/card-type.dto';

@Controller('card-types')
export class CardTypesController {
  constructor(private readonly types: CardTypesService) {}

  /** Open to everyone signed in: it fills forms and filters. */
  @Get()
  @SignedIn()
  listCardTypes(): Promise<CardTypeDto[]> {
    return this.types.list();
  }

  @Post()
  @Can('design.manage')
  createCardType(@Body() dto: SaveCardTypeDto): Promise<CardTypeDto> {
    return this.types.create(dto);
  }

  @Put(':id')
  @Can('design.manage')
  updateCardType(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveCardTypeDto,
  ): Promise<CardTypeDto> {
    return this.types.update(id, dto);
  }

  @Delete(':id')
  @Can('design.manage')
  @HttpCode(204)
  deleteCardType(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.types.remove(id);
  }
}
