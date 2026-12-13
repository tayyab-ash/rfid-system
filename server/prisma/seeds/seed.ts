import z from 'zod';
import { PrismaClient } from '../../generated/prisma/client';
import { hashPassword } from '../../src/modules/auth/password';
import { createPrismaAdapter } from '../../src/prisma/prisma.adapter';
import { seedDesigns } from './designs';
import { seedPersonTypes } from './person-types';
import { seedRoles } from './roles';
import { seedSampleData } from './sample-data';

const seedEnv = z.object({
  SEED_ADMIN_EMAIL: z.email().toLowerCase(),
  SEED_ADMIN_PASSWORD: z.string().min(12, 'must be at least 12 characters'),
  SEED_SAMPLE_DATA: z.enum(['true', 'false']).default('false'),
});

const prisma = new PrismaClient({ adapter: createPrismaAdapter() });

/**
 * Creates the first administrator. Does nothing once anyone has full access,
 * so running the seed again cannot bring back an account you disabled.
 */
async function seedAdmin(email: string, password: string): Promise<void> {
  const role = await prisma.role.findFirst({
    where: { isSuper: true },
    include: { _count: { select: { users: true } } },
  });
  if (!role || role._count.users > 0) return;

  const roles = { create: { roleId: role.id } };
  await prisma.user.upsert({
    where: { email },
    update: { roles },
    create: {
      email,
      firstName: 'System',
      lastName: 'Administrator',
      passwordHash: await hashPassword(password),
      roles,
    },
  });
}

/** Safe to run again. */
async function main(): Promise<void> {
  // eslint-disable-next-line no-restricted-syntax -- only the seed needs these
  const env = seedEnv.parse(process.env);
  await seedPersonTypes(prisma); // before the roles, which refer to them
  await seedRoles(prisma);
  await seedAdmin(env.SEED_ADMIN_EMAIL, env.SEED_ADMIN_PASSWORD);
  const withSamples = env.SEED_SAMPLE_DATA === 'true';
  if (withSamples) await seedSampleData(prisma);
  await seedDesigns(prisma, withSamples);
}

main()
  .catch((error: unknown) => {
    process.stderr.write(`${String(error)}\n`);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
