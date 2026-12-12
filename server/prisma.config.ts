import { config } from '@dotenvx/dotenvx';
import { defineConfig } from 'prisma/config';

config({ quiet: true, noOps: true, ignore: ['MISSING_ENV_FILE'] });

// Does not use ENV, so that `npm install` can generate the client before a
// .env file exists.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'ts-node prisma/seeds/seed.ts',
  },
  datasource: { url: process.env.DATABASE_URL ?? '' },
});
