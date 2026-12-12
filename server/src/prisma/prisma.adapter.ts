import { PrismaPg } from '@prisma/adapter-pg';
import { ENV } from '../config/env.config';

/**
 * Prisma's adapter drops the zone from timestamps and assumes UTC. On a server
 * set to another zone, every stored time would be wrong by that offset.
 */
export const createPrismaAdapter = (): PrismaPg =>
  new PrismaPg({
    connectionString: ENV.DATABASE_URL,
    options: '-c TimeZone=UTC',
  });
