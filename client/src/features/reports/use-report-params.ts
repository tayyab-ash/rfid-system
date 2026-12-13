import { useSearchParams } from 'react-router-dom';

/** The filters of a report, in the address. An empty value clears one. */
export function useReportParams() {
  const [search, setSearch] = useSearchParams();
  const setParams = (changes: Record<string, string>) =>
    setSearch(
      (current) => {
        const next = new URLSearchParams(current);
        for (const [key, value] of Object.entries(changes)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        return next;
      },
      { replace: true },
    );
  return [(name: string) => search.get(name) ?? undefined, setParams] as const;
}
