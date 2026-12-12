import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/client';
import { AuditService } from '../../common/audit/audit.service';
import { assertHoldsAll } from '../../common/auth-user';
import type { AuthUser } from '../../common/auth-user';
import { AppException } from '../../common/errors/app.exception';
import {
  ALL_PERMISSIONS,
  isKnownGrant,
  parseGrant,
  PERMISSION_GROUPS,
  toGrant,
} from '../../common/permissions';
import { PrismaService } from '../../prisma/prisma.service';
import type { RoleDto, RoleListDto, SaveRoleDto } from './dto/role.dto';

const INCLUDE = {
  permissions: { select: { permission: true, scope: true } },
  _count: { select: { users: true } },
} satisfies Prisma.RoleInclude;

type RoleRow = Prisma.RoleGetPayload<{ include: typeof INCLUDE }>;

const toDto = (role: RoleRow): RoleDto => ({
  id: role.id,
  name: role.name,
  description: role.description,
  isSuper: role.isSuper,
  permissions: role.isSuper
    ? ALL_PERMISSIONS
    : role.permissions.map(({ permission, scope }) =>
        toGrant(permission, scope),
      ),
  userCount: role._count.users,
});

@Injectable()
export class RolesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(): Promise<RoleListDto> {
    const [roles, personTypes] = await Promise.all([
      this.prisma.role.findMany({
        include: INCLUDE,
        orderBy: [{ isSuper: 'desc' }, { name: 'asc' }],
      }),
      this.prisma.personType.findMany({
        select: { id: true, pluralName: true },
        orderBy: { pluralName: 'asc' },
      }),
    ]);
    return {
      roles: roles.map(toDto),
      groups: PERMISSION_GROUPS.map(({ permissions, ...group }) => ({
        ...group,
        permissions: [...permissions],
      })),
      personTypes,
    };
  }

  create(actor: AuthUser, dto: SaveRoleDto): Promise<RoleDto> {
    this.assertMayChange(actor, dto.permissions);
    return this.prisma.$transaction(async (tx) => {
      const { permissions, ...fields } = dto;
      await this.assertKnown(tx, permissions);
      const role = await tx.role.create({
        data: {
          ...fields,
          permissions: {
            create: permissions.map(parseGrant),
          },
        },
        include: INCLUDE,
      });
      await this.audit.record(
        {
          action: 'role.created',
          entityType: 'role',
          entityId: role.id,
          after: dto,
        },
        tx,
      );
      return toDto(role);
    });
  }

  update(actor: AuthUser, id: string, dto: SaveRoleDto): Promise<RoleDto> {
    return this.prisma.$transaction(async (tx) => {
      const before = await this.findEditable(tx, id);
      const current = new Set(before.permissions);
      const next = new Set(dto.permissions);
      const added = dto.permissions.filter((key) => !current.has(key));
      const removed = before.permissions.filter((key) => !next.has(key));
      await this.assertKnown(tx, added);
      this.assertMayChange(actor, [...added, ...removed]);

      const role = await tx.role.update({
        where: { id },
        data: {
          name: dto.name,
          description: dto.description,
          permissions: {
            // Prisma reads an empty OR as "nothing", which is what we want
            deleteMany: { OR: removed.map(parseGrant) },
            createMany: { data: added.map(parseGrant), skipDuplicates: true },
          },
        },
        include: INCLUDE,
      });
      await this.audit.record(
        {
          action: 'role.updated',
          entityType: 'role',
          entityId: id,
          before: {
            name: before.name,
            description: before.description,
            permissions: before.permissions,
          },
          after: dto,
        },
        tx,
      );
      return toDto(role);
    });
  }

  async remove(actor: AuthUser, id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const role = await this.findEditable(tx, id);
      this.assertMayChange(actor, role.permissions);
      if (role.userCount > 0) {
        throw new AppException(
          'CONFLICT',
          'People still have this role. Give them another role first.',
        );
      }
      await tx.role.delete({ where: { id } });
      await this.audit.record(
        {
          action: 'role.deleted',
          entityType: 'role',
          entityId: id,
          before: { name: role.name, permissions: role.permissions },
        },
        tx,
      );
    });
  }

  private async findEditable(
    tx: Prisma.TransactionClient,
    id: string,
  ): Promise<RoleDto> {
    const role = await tx.role.findUnique({ where: { id }, include: INCLUDE });
    if (!role) throw new AppException('NOT_FOUND');
    if (role.isSuper) {
      throw new AppException(
        'FORBIDDEN',
        'This role always has full access and cannot be changed.',
      );
    }
    return toDto(role);
  }

  private async assertKnown(
    tx: Prisma.TransactionClient,
    grants: string[],
  ): Promise<void> {
    const types = await tx.personType.findMany({ select: { id: true } });
    const typeIds = new Set(types.map(({ id }) => id));
    if (!grants.every((grant) => isKnownGrant(grant, typeIds))) {
      throw new AppException('VALIDATION_FAILED', undefined, {
        permissions: ['One of these permissions does not exist'],
      });
    }
  }

  private assertMayChange(actor: AuthUser, permissions: string[]): void {
    assertHoldsAll(
      actor,
      { isSuper: false, grants: permissions },
      'You can only give or remove permissions that you have yourself.',
    );
  }
}
