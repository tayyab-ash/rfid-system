import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';

type Tab = { title: string; to: string; isCurrent: boolean; count?: number };

/** Links that look like tabs: each one has its own address. */
export function Tabs({ label, tabs }: { label: string; tabs: Tab[] }) {
  return (
    <nav aria-label={label} className="flex gap-6 overflow-x-auto">
      {tabs.map(({ title, to, isCurrent, count }) => (
        <Link
          key={to}
          to={to}
          aria-current={isCurrent ? 'page' : undefined}
          className={cn(
            'focus-inset shrink-0 border-b-2 pt-2 pb-2.5 text-sm font-medium',
            isCurrent ? 'border-primary' : 'text-muted-foreground hover:text-foreground border-transparent',
          )}
        >
          {title}
          {count !== undefined && (
            <span className="text-muted-foreground font-normal tabular-nums"> {count.toLocaleString()}</span>
          )}
        </Link>
      ))}
    </nav>
  );
}
