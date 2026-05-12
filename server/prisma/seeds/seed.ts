import { PrismaClient } from '../../generated/prisma/client';
import { seedUsers } from './users.seed';
import { PrismaPg } from '@prisma/adapter-pg';
import 'dotenv/config';
import { ENV } from '../../src/config/env.config';
import { Logger } from '@nestjs/common';

const logger = new Logger(main.name);

const prisma = new PrismaClient({
  adapter: new PrismaPg({
    connectionString: ENV.DATABASE_URL,
  }),
});

async function main(): Promise<void> {
  logger.log('Seeding...');
  await seedUsers(prisma);
}

main()
  .catch((e) => {
    logger.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
