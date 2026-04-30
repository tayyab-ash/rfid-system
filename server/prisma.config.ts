import { defineConfig } from 'prisma/config';
import { ENV } from './src/config/env.config';

const databaseUrl = ENV.DATABASE_URL;

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'ts-node prisma/seeds/seed.ts',
  },
  datasource: {
    url: databaseUrl,
  },
});
