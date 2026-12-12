import { Injectable, Logger } from '@nestjs/common';
import type { Prisma, User } from '../../../generated/prisma/client';
import { AuditService } from '../../common/audit/audit.service';
import { assertHoldsAll, holdsAll } from '../../common/auth-user';
import type { AccessLevel, AuthUser } from '../../common/auth-user';
import { AppException } from '../../common/errors/app.exception';
import { matchesText, toSkipTake } from '../../common/pagination';
import { toGrant } from '../../common/permissions';
import { PrismaService } from '../../prisma/prisma.service';
import { PasswordsService } from '../auth/passwords.service';
import type {
  InvitedUserDto,
  RoleRefDto,
  SaveUserDto,
  UserDto,
  UserPageDto,
  UserQueryDto,
  UserStatus,
} from './dto/user.dto';

const ROLE_INCLUDE = {
  permissions: { select: { permission: true, scope: true } },
} satisfies Prisma.RoleInclude;
const INCLUDE = {
  roles: { include: { role: { include: ROLE_INCLUDE } } },
} satisfies Prisma.UserInclude;

type RoleRow = Prisma.RoleGetPayload<{ include: typeof ROLE_INCLUDE }>;
type UserRow = Prisma.UserGetPayload<{ include: typeof INCLUDE }>;

const STATUS_FILTER: Record<UserStatus, Prisma.UserWhereInput> = {
  active: { isActive: true, passwordHash: { not: null } },
  invited: { isActive: true, passwordHash: null },
  disabled: { isActive: false },
};

const statusOf = (user: User): UserStatus => {
  if (!user.isActive) return 'disabled';
  return user.passwordHash ? 'active' : 'invited';
};

/** The combined access of some roles, in the form assertHoldsAll expects. */
const accessOf = (roles: RoleRow[]): AccessLevel => ({
  isSuper: roles.some((role) => role.isSuper),
  grants: roles.flatMap((role) =>
    role.permissions.map(({ permission, scope }) => toGrant(permission, scope)),
  ),
});

const toDto = (actor: AuthUser, user: UserRow): UserDto => ({
  id: user.id,
  email: user.email,
  firstName: user.firstName,
  lastName: user.lastName,
  phone: user.phone,
  status: statusOf(user),
  lastLoginAt: user.lastLoginAt,
  createdAt: user.createdAt,
  roles: user.roles.map(({ role }) => ({ id: role.id, name: role.name })),
  canManage: holdsAll(actor, accessOf(user.roles.map(({ role }) => role))),
});

/** What the audit log keeps about a user. */
const toAudit = (user: UserRow): object => ({
  email: user.email,
  firstName: user.firstName,
  lastName: user.lastName,
  phone: user.phone,
  isActive: user.isActive,
  roles: user.roles.map(({ role }) => role.name),
});

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordsService,
    private readonly audit: AuditService,
  ) {}

  async list(actor: AuthUser, query: UserQueryDto): Promise<UserPageDto> {
    const where: Prisma.UserWhereInput = {
      ...(query.status && STATUS_FILTER[query.status]),
      ...(query.roleId && { roles: { some: { roleId: query.roleId } } }),
      // Each word must match somewhere, so "ada love" finds Ada Lovelace
      AND: query.q
        ?.split(/\s+/)
        .map((word) =>
          matchesText(word, ['firstName', 'lastName', 'email', 'phone']),
        ),
    };
    const direction =
      query.sort === 'lastLoginAt'
        ? ({ sort: query.order, nulls: 'last' } as const)
        : query.order;
    const [users, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        include: INCLUDE,
        orderBy: [{ [query.sort]: direction }, { id: 'asc' }],
        ...toSkipTake(query),
      }),
      this.prisma.user.count({ where }),
    ]);
    return { items: users.map((user) => toDto(actor, user)), total };
  }

  async assignableRoles(actor: AuthUser): Promise<RoleRefDto[]> {
    const roles = await this.prisma.role.findMany({
      include: ROLE_INCLUDE,
      orderBy: { name: 'asc' },
    });
    return roles
      .filter((role) => holdsAll(actor, accessOf([role])))
      .map(({ id, name }) => ({ id, name }));
  }

  /** Creates the account without a password and emails a link to choose one. */
  async invite(actor: AuthUser, dto: SaveUserDto): Promise<InvitedUserDto> {
    const { roleIds, ...fields } = dto;
    const user = await this.prisma.$transaction(async (tx) => {
      await this.assertMayAssign(tx, actor, roleIds);
      const created = await tx.user.create({
        data: {
          ...fields,
          roles: { create: roleIds.map((roleId) => ({ roleId })) },
        },
        include: INCLUDE,
      });
      await this.audit.record(
        {
          action: 'user.invited',
          entityType: 'user',
          entityId: created.id,
          after: toAudit(created),
        },
        tx,
      );
      return created;
    });
    return {
      user: toDto(actor, user),
      emailSent: await this.trySendInvite(user),
    };
  }

  async resendInvite(actor: AuthUser, id: string): Promise<void> {
    const user = await this.findManageable(this.prisma, actor, id);
    if (statusOf(user) !== 'invited') {
      throw new AppException('CONFLICT', 'This person has no open invite.');
    }
    await this.passwords.sendLink(user, 'INVITE');
  }

  update(actor: AuthUser, id: string, dto: SaveUserDto): Promise<UserDto> {
    return this.prisma.$transaction(async (tx) => {
      await this.lockAccessChanges(tx);
      const before = await this.findManageable(tx, actor, id);
      const { roleIds, ...fields } = dto;

      const current = before.roles.map(({ roleId }) => roleId);
      const added = roleIds.filter((roleId) => !current.includes(roleId));
      const removed = current.filter((roleId) => !roleIds.includes(roleId));
      if (added.length + removed.length > 0) {
        if (id === actor.id) {
          throw new AppException(
            'FORBIDDEN',
            'You cannot change your own roles. Ask another administrator.',
          );
        }
        await this.assertMayAssign(tx, actor, added);
      }

      const after = await tx.user.update({
        where: { id },
        data: {
          ...fields,
          roles: {
            deleteMany: { roleId: { in: removed } },
            create: added.map((roleId) => ({ roleId })),
          },
        },
        include: INCLUDE,
      });
      // A link sent to the old address must not open the account
      if (after.email !== before.email) {
        await tx.passwordLink.deleteMany({ where: { userId: id } });
      }
      if (removed.length > 0) await this.assertSuperAdminRemains(tx, before);
      await this.audit.record(
        {
          action: 'user.updated',
          entityType: 'user',
          entityId: id,
          before: toAudit(before),
          after: toAudit(after),
        },
        tx,
      );
      return toDto(actor, after);
    });
  }

  /** Disabling ends the person's sessions at once. */
  setActive(actor: AuthUser, id: string, isActive: boolean): Promise<UserDto> {
    if (id === actor.id) {
      throw new AppException('FORBIDDEN', 'You cannot disable yourself.');
    }
    return this.prisma.$transaction(async (tx) => {
      await this.lockAccessChanges(tx);
      const before = await this.findManageable(tx, actor, id);
      const user = await tx.user.update({
        where: { id },
        data: { isActive },
        include: INCLUDE,
      });
      if (!isActive) {
        await tx.authSession.updateMany({
          where: { userId: id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        await tx.passwordLink.deleteMany({ where: { userId: id } });
        await this.assertSuperAdminRemains(tx, before);
      }
      await this.audit.record(
        {
          action: isActive ? 'user.enabled' : 'user.disabled',
          entityType: 'user',
          entityId: id,
        },
        tx,
      );
      return toDto(actor, user);
    });
  }

  private async trySendInvite(user: User): Promise<boolean> {
    try {
      await this.passwords.sendLink(user, 'INVITE');
      return true;
    } catch (error) {
      this.logger.error({ err: error }, 'Invite email failed');
      return false;
    }
  }

  /**
   * Editing someone with more access than yourself would be a way to take
   * over their account, for example by changing their email address.
   */
  private async findManageable(
    db: Prisma.TransactionClient,
    actor: AuthUser,
    id: string,
  ): Promise<UserRow> {
    const user = await db.user.findUnique({ where: { id }, include: INCLUDE });
    if (!user) throw new AppException('NOT_FOUND');
    assertHoldsAll(
      actor,
      accessOf(user.roles.map(({ role }) => role)),
      'This person has more access than you, so you cannot change them.',
    );
    return user;
  }

  private async assertMayAssign(
    tx: Prisma.TransactionClient,
    actor: AuthUser,
    roleIds: string[],
  ): Promise<void> {
    const roles = await tx.role.findMany({
      where: { id: { in: roleIds } },
      include: ROLE_INCLUDE,
    });
    if (roles.length !== roleIds.length) {
      throw new AppException('VALIDATION_FAILED', undefined, {
        roleIds: ['One of these roles no longer exists'],
      });
    }
    assertHoldsAll(
      actor,
      accessOf(roles),
      'You can only give roles with permissions that you have yourself.',
    );
  }

  /** Makes changes that affect access run one after another. */
  private async lockAccessChanges(tx: Prisma.TransactionClient): Promise<void> {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('user-access'))`;
  }

  /** Two super admins removing each other at once would lock everyone out. */
  private async assertSuperAdminRemains(
    tx: Prisma.TransactionClient,
    changed: UserRow,
  ): Promise<void> {
    if (!changed.roles.some(({ role }) => role.isSuper)) return;
    const remaining = await tx.user.count({
      where: {
        ...STATUS_FILTER.active,
        roles: { some: { role: { isSuper: true } } },
      },
    });
    if (remaining === 0) {
      throw new AppException(
        'CONFLICT',
        'At least one active person must keep full access.',
      );
    }
  }
}
