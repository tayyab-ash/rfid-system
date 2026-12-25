import { Prisma } from '../../../generated/prisma/client';

/** For raw SQL on "people p": only the person types someone may see. */
export const onlyTypes = (types: 'all' | string[]): Prisma.Sql =>
  types === 'all'
    ? Prisma.empty
    : Prisma.sql`AND p.type_id = ANY(${types}::uuid[])`;

/** For raw SQL on "people p": every word is in the name or the ID number. */
export function personSearch(q: string | undefined): Prisma.Sql {
  const words = (q ?? '').split(/\s+/).filter(Boolean);
  if (words.length === 0) return Prisma.empty;
  const matches = words.map((word) => {
    const pattern = `%${word.replace(/[\\%_]/g, '\\$&')}%`;
    return Prisma.sql`AND (p.full_name ILIKE ${pattern} OR p.identifier ILIKE ${pattern})`;
  });
  return Prisma.join(matches, ' ');
}
