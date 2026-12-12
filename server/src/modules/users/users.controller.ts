import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { Can, CurrentUser } from '../../common/auth-user';
import type { AuthUser } from '../../common/auth-user';
import {
  InvitedUserDto,
  RoleRefDto,
  SaveUserDto,
  SetUserActiveDto,
  UserDto,
  UserPageDto,
  UserQueryDto,
} from './dto/user.dto';
import { UsersService } from './users.service';

@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @Can('user.read')
  listUsers(
    @CurrentUser() actor: AuthUser,
    @Query() query: UserQueryDto,
  ): Promise<UserPageDto> {
    return this.users.list(actor, query);
  }

  @Get('assignable-roles')
  @Can('user.manage')
  listAssignableRoles(@CurrentUser() actor: AuthUser): Promise<RoleRefDto[]> {
    return this.users.assignableRoles(actor);
  }

  @Post()
  @Can('user.manage')
  inviteUser(
    @CurrentUser() actor: AuthUser,
    @Body() dto: SaveUserDto,
  ): Promise<InvitedUserDto> {
    return this.users.invite(actor, dto);
  }

  @Put(':id')
  @Can('user.manage')
  updateUser(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveUserDto,
  ): Promise<UserDto> {
    return this.users.update(actor, id, dto);
  }

  @Put(':id/active')
  @Can('user.manage')
  setUserActive(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetUserActiveDto,
  ): Promise<UserDto> {
    return this.users.setActive(actor, id, dto.isActive);
  }

  @Post(':id/invite')
  @Can('user.manage')
  @HttpCode(204)
  resendInvite(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.users.resendInvite(actor, id);
  }
}
