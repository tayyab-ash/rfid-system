import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
  StreamableFile,
} from '@nestjs/common';
import { Can, CurrentUser } from '../../common/auth-user';
import type { AuthUser } from '../../common/auth-user';
import { Format } from '../../common/export/export.service';
import type { ExportFormat } from '../../common/export/export.service';
import {
  PersonPresenceDto,
  PresencePageDto,
  PresenceQueryDto,
  RollCallDto,
} from './dto/presence.dto';
import { PresenceService } from './presence.service';

/** Who is inside now. */
@Controller('presence')
export class PresenceController {
  constructor(private readonly presence: PresenceService) {}

  @Get()
  @Can('scan.read')
  listPresence(
    @CurrentUser() actor: AuthUser,
    @Query() query: PresenceQueryDto,
  ): Promise<PresencePageDto> {
    return this.presence.list(actor, query);
  }

  @Get('export/:format')
  @Can('data.export')
  exportPresence(
    @CurrentUser() actor: AuthUser,
    @Query() query: PresenceQueryDto,
    @Format() format: ExportFormat,
  ): Promise<StreamableFile> {
    return this.presence.export(actor, query, format);
  }

  /** Everyone at once, to print for an evacuation. */
  @Get('roll-call')
  @Can('scan.read')
  getRollCall(@CurrentUser() actor: AuthUser): Promise<RollCallDto> {
    return this.presence.rollCall(actor);
  }

  @Get('people/:id')
  @Can('scan.read')
  getPersonPresence(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PersonPresenceDto> {
    return this.presence.ofPerson(actor, id);
  }
}
