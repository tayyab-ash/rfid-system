import { useSearchParams } from 'react-router-dom';

export const PAGE_SIZES = [10, 20, 50, 100];

export type TableParams = { page: number; pageSize: number; sort: string; order: 'asc' | 'desc' };

/** Keeps paging and sorting in the URL, so a view survives reload and can be shared. */
export function useTableParams(defaults: Pick<TableParams, 'sort' | 'order'>) {
  const [search, setSearch] = useSearchParams();

  const pageSize = Number(search.get('pageSize'));
  const order = search.get('order');
  const params: TableParams = {
    page: Math.max(1, Math.trunc(Number(search.get('page'))) || 1),
    pageSize: PAGE_SIZES.includes(pageSize) ? pageSize : 20,
    sort: search.get('sort') ?? defaults.sort,
    order: order === 'asc' || order === 'desc' ? order : defaults.order,
  };

  /** Any change other than the page itself returns to the first page. */
  const setParams = (changes: Partial<TableParams>) => {
    setSearch(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete('page');
        for (const [key, value] of Object.entries(changes)) next.set(key, String(value));
        return next;
      },
      { replace: true },
    );
  };

  return [params, setParams] as const;
}
