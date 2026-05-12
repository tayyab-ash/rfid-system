import { PrismaClient } from '../../generated/prisma/client';
import * as argon2 from 'argon2';

const DEFAULT_SEED_PASSWORD = 'password123';

const SEED_USERS = [
  {
    email: 'mtayab.ash@gmail.com',
    firstName: 'Test',
    lastName: 'User',
    phone: '1234567890',
  },
  {
    email: 'test2@test.com',
    firstName: 'Test2',
    lastName: 'User2',
    phone: '1234567890',
  },
] as const;

export async function seedUsers(prisma: PrismaClient): Promise<void> {
  const plainPassword = DEFAULT_SEED_PASSWORD;
  const passwordHash = await argon2.hash(plainPassword, {
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });

  await prisma.$transaction(
    SEED_USERS.map(({ email, firstName, lastName, phone }) =>
      prisma.user.upsert({
        where: { email },
        update: { firstName, lastName, phone, passwordHash },
        create: {
          email,
          firstName,
          lastName,
          phone,
          passwordHash,
          username: email,
        },
      }),
    ),
  );
}
