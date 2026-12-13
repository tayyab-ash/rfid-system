import { Button } from '@/components/ui/button';

type PagerProps = { page: number; pageCount: number; onChange: (page: number) => void };

/** The first, the last and those around the current page. Null stands for a gap. */
function pagesToShow(page: number, pageCount: number): (number | null)[] {
  const near = [1, page - 1, page, page + 1, pageCount].filter((one) => one >= 1 && one <= pageCount);
  return [...new Set(near)].flatMap((one, index, all) => (index > 0 && one - all[index - 1] > 1 ? [null, one] : [one]));
}

export function Pager({ page, pageCount, onChange }: PagerProps) {
  return (
    <nav aria-label="Pages" className="flex flex-wrap items-center gap-2">
      <span className="sr-only">
        Page {page} of {pageCount}
      </span>
      <Button
        variant="outline"
        aria-label="Previous page"
        disabled={page <= 1}
        onClick={() => onChange(Math.min(page - 1, pageCount))}
      >
        Previous
      </Button>
      {pagesToShow(page, pageCount).map((one, index) =>
        one === null ? (
          <span key={`gap-${index}`} className="text-muted-foreground">
            …
          </span>
        ) : (
          <Button
            key={one}
            variant="outline"
            aria-label={`Page ${one}`}
            aria-current={one === page ? 'page' : undefined}
            className="aria-[current=page]:bg-foreground aria-[current=page]:text-background aria-[current=page]:border-foreground min-w-9 px-2 tabular-nums max-sm:hidden"
            onClick={() => onChange(one)}
          >
            {one.toLocaleString()}
          </Button>
        ),
      )}
      <Button variant="outline" aria-label="Next page" disabled={page >= pageCount} onClick={() => onChange(page + 1)}>
        Next
      </Button>
    </nav>
  );
}
