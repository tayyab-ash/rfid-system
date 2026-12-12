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
import { Can, CurrentUser } from '../../common/auth-user';
import type { AuthUser } from '../../common/auth-user';
import { RoleDto, RoleListDto, SaveRoleDto } from './dto/role.dto';
import { RolesService } from './roles.service';

@Controller('roles')
export class RolesController {
  constructor(private readonly roles: RolesService) {}

  @Get()
  @Can('role.read')
  listRoles(): Promise<RoleListDto> {
    return this.roles.list();
  }

  @Post()
  @Can('role.manage')
  createRole(
    @CurrentUser() actor: AuthUser,
    @Body() dto: SaveRoleDto,
  ): Promise<RoleDto> {
    return this.roles.create(actor, dto);
  }

  @Put(':id')
  @Can('role.manage')
  updateRole(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveRoleDto,
  ): Promise<RoleDto> {
    return this.roles.update(actor, id, dto);
  }

  @Delete(':id')
  @Can('role.manage')
  @HttpCode(204)
  deleteRole(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.roles.remove(actor, id);
  }
}
