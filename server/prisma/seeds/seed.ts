import z from 'zod';
import { PrismaClient } from '../../generated/prisma/client';
import { hashPassword } from '../../src/modules/auth/password';
import { createPrismaAdapter } from '../../src/prisma/prisma.adapter';

const seedEnv = z.object({
  SEED_ADMIN_EMAIL: z.email().toLowerCase(),
  SEED_ADMIN_PASSWORD: z.string().min(12, 'must be at least 12 characters'),
});

const prisma = new PrismaClient({ adapter: createPrismaAdapter() });

/** Safe to run again: an existing administrator is left unchanged. */
async function main(): Promise<void> {
  // eslint-disable-next-line no-restricted-syntax -- only the seed needs these
  const env = seedEnv.parse(process.env);
  const email = env.SEED_ADMIN_EMAIL;
  await prisma.user.upsert({
    where: { email },
    update: {},
    create: {
      email,
      username: email,
      firstName: 'System',
      lastName: 'Administrator',
      passwordHash: await hashPassword(env.SEED_ADMIN_PASSWORD),
    },
  });
}

main()
  .catch((error: unknown) => {
    process.stderr.write(`${String(error)}\n`);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
