import type { PrismaClient } from '../../generated/prisma/client';
import { ALL_PERMISSIONS, EVERYONE } from '../../src/common/permissions';
import type { Permission } from '../../src/common/permissions';

type SeedRole = {
  name: string;
  description: string;
  isSuper?: boolean;
  permissions: Permission[];
  /** Permissions for one person type only, by the type's key. */
  permissionsFor?: Partial<Record<'students' | 'employees', Permission[]>>;
};

const READ_EVERYTHING: Permission[] = [
  'person.read',
  'card.read',
  'scan.read',
  'user.read',
  'role.read',
  'report.read',
  'audit.read',
];
const MANAGE_PEOPLE: Permission[] = [
  'person.read',
  'person.manage',
  'person.block',
  'person.import',
];

const HANDLE_CARDS: Permission[] = [
  'card.read',
  'card.request',
  'card.deliver',
  'scan.read',
  'report.read',
  'data.export',
];

/**
 * Starting points that match how a campus card office divides its work. They
 * can be renamed, changed or deleted in the app. Later features add their own
 * permissions here.
 */
export const SEED_ROLES: SeedRole[] = [
  {
    name: 'Super Admin',
    description: 'Full access to everything, including future features.',
    isSuper: true,
    permissions: [],
  },
  {
    name: 'Admin',
    description: 'Runs the system day to day.',
    permissions: [
      ...READ_EVERYTHING,
      ...MANAGE_PEOPLE,
      ...HANDLE_CARDS,
      'card.print',
      'card.assign',
      'card.override',
      'payment.manage',
      'gate.validate',
      'gate.manage',
      'design.manage',
      'person.delete',
      'person_type.manage',
      'lookup.manage',
      'settings.manage',
      'user.manage',
    ],
  },
  {
    name: 'Auditor',
    description: 'Can look at everything and change nothing.',
    permissions: READ_EVERYTHING,
  },
  {
    name: 'Student Affairs',
    description: 'Student records, card requests and delivery.',
    permissions: [],
    permissionsFor: { students: [...MANAGE_PEOPLE, ...HANDLE_CARDS] },
  },
  {
    name: 'HR',
    description: 'Employee records, card requests and delivery.',
    permissions: [],
    permissionsFor: {
      employees: [...MANAGE_PEOPLE, ...HANDLE_CARDS, 'person.delete'],
    },
  },
  {
    name: 'Procurement',
    description: 'Prints cards.',
    permissions: ['person.read', 'card.read', 'card.print'],
  },
  {
    name: 'RFID Team',
    description: 'Assigns RFID numbers to printed cards.',
    permissions: ['person.read', 'card.read', 'card.assign', 'scan.read'],
  },
  {
    name: 'Finance',
    description: 'Records reprint payments.',
    permissions: ['payment.manage', 'report.read', 'data.export'],
  },
  {
    name: 'Gate Operator',
    description: 'Checks cards at the gate.',
    permissions: ['gate.validate'],
  },
];

/** Permissions seeded before this list was kept, so not to be given again. */
const FIRST_PERMISSIONS: Permission[] = [
  'user.read',
  'user.manage',
  'role.read',
  'role.manage',
  'lookup.manage',
  'settings.manage',
];
const SEEDED_KEY = 'seeded-permissions';

/**
 * Creates the starting roles on a new install. On an existing one it only
 * gives these roles the permissions that are new in this version, so changes
 * made in the app are never undone.
 */
export async function seedRoles(prisma: PrismaClient): Promise<void> {
  const isNew = (await prisma.role.count()) === 0;
  const seeded = await prisma.setting.findUnique({
    where: { key: SEEDED_KEY },
  });
  const known = new Set(
    isNew ? [] : ((seeded?.value as string[] | undefined) ?? FIRST_PERMISSIONS),
  );
  const types = await prisma.personType.findMany();

  for (const { permissions, permissionsFor = {}, ...role } of SEED_ROLES) {
    const row = isNew
      ? await prisma.role.create({ data: role })
      : await prisma.role.findUnique({ where: { name: role.name } });
    if (!row || row.isSuper) continue;
    const grants = [
      ...permissions.map((permission) => ({ permission, scope: EVERYONE })),
      ...types.flatMap(({ id, key }) =>
        (permissionsFor[key as keyof typeof permissionsFor] ?? []).map(
          (permission) => ({ permission, scope: id }),
        ),
      ),
    ];
    await prisma.rolePermission.createMany({
      data: grants
        .filter(({ permission }) => !known.has(permission))
        .map((grant) => ({ ...grant, roleId: row.id })),
      skipDuplicates: true,
    });
  }
  await prisma.setting.upsert({
    where: { key: SEEDED_KEY },
    create: { key: SEEDED_KEY, value: ALL_PERMISSIONS },
    update: { value: ALL_PERMISSIONS },
  });
}
