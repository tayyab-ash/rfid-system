import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Put,
  Query,
} from '@nestjs/common';
import { IsUUID } from 'class-validator';
import { Can, CurrentUser } from '../../common/auth-user';
import type { AuthUser } from '../../common/auth-user';
import { PersonDraftDto, SavePersonDraftDto } from './dto/person-draft.dto';
import { PersonDraftsService } from './person-drafts.service';

class DraftQueryDto {
  @IsUUID()
  typeId: string;
}

@Controller('person-drafts')
@Can('person.manage')
export class PersonDraftsController {
  constructor(private readonly drafts: PersonDraftsService) {}

  @Get()
  listPersonDrafts(
    @CurrentUser() actor: AuthUser,
    @Query() { typeId }: DraftQueryDto,
  ): Promise<PersonDraftDto[]> {
    return this.drafts.list(actor, typeId);
  }

  /** The client chooses the id, so saving again goes to the same draft. */
  @Put(':id')
  savePersonDraft(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SavePersonDraftDto,
  ): Promise<PersonDraftDto> {
    return this.drafts.save(actor, id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  deletePersonDraft(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.drafts.remove(actor, id);
  }
}
