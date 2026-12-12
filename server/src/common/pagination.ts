import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';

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

export type Page<T> = { items: T[]; total: number };

export const toSkipTake = (
  query: PageQueryDto,
): { skip: number; take: number } => ({
  skip: (query.page - 1) * query.pageSize,
  take: query.pageSize,
});
