import type { PrismaClient } from '../../generated/prisma/client';
import type { Permission } from '../../src/common/permissions';

type SeedRole = {
  name: string;
  description: string;
  isSuper?: boolean;
  permissions: Permission[];
};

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
      'user.read',
      'user.manage',
      'role.read',
      'lookup.manage',
      'settings.manage',
    ],
  },
  {
    name: 'Auditor',
    description: 'Can look at everything and change nothing.',
    permissions: ['user.read', 'role.read'],
  },
  {
    name: 'Student Affairs',
    description: 'Student records, card requests and delivery.',
    permissions: [],
  },
  {
    name: 'HR',
    description: 'Employee records, card requests and delivery.',
    permissions: [],
  },
  {
    name: 'Procurement',
    description: 'Prints cards.',
    permissions: [],
  },
  {
    name: 'RFID Team',
    description: 'Assigns RFID numbers to printed cards.',
    permissions: [],
  },
  {
    name: 'Finance',
    description: 'Records reprint payments.',
    permissions: [],
  },
  {
    name: 'Gate Operator',
    description: 'Checks cards at the gate.',
    permissions: [],
  },
];

/** Runs only on a new install, so it never undoes changes made in the app. */
export async function seedRoles(prisma: PrismaClient): Promise<void> {
  if ((await prisma.role.count()) > 0) return;
  for (const { permissions, ...role } of SEED_ROLES) {
    await prisma.role.create({
      data: {
        ...role,
        permissions: {
          create: permissions.map((permission) => ({ permission })),
        },
      },
    });
  }
}
