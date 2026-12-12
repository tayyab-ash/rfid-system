import { useSearchParams } from 'react-router-dom';

export const PAGE_SIZES = [10, 20, 50, 100];

/** Filters that are not set are left out, so this can be sent to the API as it is. */
export type TableParams<Filter extends string = never> = {
  page: number;
  pageSize: number;
  sort: string;
  order: 'asc' | 'desc';
} & Partial<Record<Filter, string>>;

type Options<Filter extends string> = Pick<TableParams, 'sort' | 'order'> & { filters?: readonly Filter[] };

/** Keeps paging, sorting and filters in the URL, so a view survives reload and can be shared. */
export function useTableParams<Filter extends string = never>(defaults: Options<Filter>) {
  const [search, setSearch] = useSearchParams();

  const pageSize = Number(search.get('pageSize'));
  const order = search.get('order');
  const filters = (defaults.filters ?? []).flatMap((name) => {
    const value = search.get(name);
    return value ? [[name, value]] : [];
  });
  const params = {
    page: Math.max(1, Math.trunc(Number(search.get('page'))) || 1),
    pageSize: PAGE_SIZES.includes(pageSize) ? pageSize : 20,
    sort: search.get('sort') ?? defaults.sort,
    order: order === 'asc' || order === 'desc' ? order : defaults.order,
    ...Object.fromEntries(filters),
  } as TableParams<Filter>;

  /** Any change other than the page itself returns to the first page. An empty value clears a filter. */
  const setParams = (changes: Partial<Record<keyof TableParams | Filter, string | number>>) => {
    setSearch(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete('page');
        for (const [key, value] of Object.entries<string | number | undefined>(changes)) {
          if (value === '' || value === undefined) next.delete(key);
          else next.set(key, String(value));
        }
        return next;
      },
      { replace: true },
    );
  };

  return [params, setParams] as const;
}
