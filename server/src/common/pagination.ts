import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Trim } from './transforms';

/** Base class for list endpoints. Subclass it to add filters and a sort field. */
export class PageQueryDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsOptional()
  page: number = 1;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  @IsOptional()
  pageSize: number = 20;

  @IsIn(['asc', 'desc'])
  @IsOptional()
  order: 'asc' | 'desc' = 'desc';
}

/** For lists with a search box. */
export class SearchQueryDto extends PageQueryDto {
  @Trim()
  @IsString()
  @MaxLength(100)
  @IsOptional()
  q?: string;
}

export type Page<T> = { items: T[]; total: number };

export const toSkipTake = (
  query: PageQueryDto,
): { skip: number; take: number } => ({
  skip: (query.page - 1) * query.pageSize,
  take: query.pageSize,
});

type TextFilter = { contains: string; mode: 'insensitive' };

/** Matches rows where any of the fields contains the text, in any letter case. */
export function matchesText<Field extends string>(
  q: string | undefined,
  fields: readonly Field[],
): { OR?: Record<Field, TextFilter>[] } {
  if (!q) return {};
  // Prisma passes % and _ through as wildcards; here they are plain text
  const contains = q.replace(/[\\%_]/g, '\\$&');
  return {
    OR: fields.map(
      (field) =>
        ({ [field]: { contains, mode: 'insensitive' } }) as Record<
          Field,
          TextFilter
        >,
    ),
  };
}
