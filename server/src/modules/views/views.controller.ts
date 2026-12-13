import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { CurrentUser, SignedIn } from '../../common/auth-user';
import type { AuthUser } from '../../common/auth-user';
import { SaveViewDto, ViewDto } from './dto/view.dto';
import { ViewsService } from './views.service';

/** Everyone has their own. They hold filters, never data. */
@Controller('views')
@SignedIn()
export class ViewsController {
  constructor(private readonly views: ViewsService) {}

  @Get()
  listViews(@CurrentUser() { id }: AuthUser): Promise<ViewDto[]> {
    return this.views.list(id);
  }

  /** Replaces the view of the same table and name, if there is one. */
  @Post()
  saveView(
    @CurrentUser() { id }: AuthUser,
    @Body() dto: SaveViewDto,
  ): Promise<ViewDto> {
    return this.views.save(id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  deleteView(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.views.remove(user.id, id);
  }
}
