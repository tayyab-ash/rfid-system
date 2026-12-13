import { Prisma } from '../../../generated/prisma/client';

/** For raw SQL on "people p": only the person types someone may see. */
export const onlyTypes = (types: 'all' | string[]): Prisma.Sql =>
  types === 'all'
    ? Prisma.empty
    : Prisma.sql`AND p.type_id = ANY(${types}::uuid[])`;
