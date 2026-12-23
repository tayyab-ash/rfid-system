import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

type StatCardProps = {
  label: string;
  value: string;
  /** The change since an earlier time. */
  delta?: { value: number; isGood: boolean };
  caption?: ReactNode;
  /** A small button beside the label */
  action?: ReactNode;
};

export function StatCard({ label, value, delta, caption, action }: StatCardProps) {
  return (
    <div className="panel px-6 py-5">
      <div className="flex min-h-4 items-center justify-between gap-2">
        <p className="text-muted-foreground text-xs">{label}</p>
        {action && <div className="-my-1.5 -me-2">{action}</div>}
      </div>
      <p className="metric mt-1">{value}</p>
      <p className="text-muted-foreground mt-1 min-h-4.5 text-xs tabular-nums">
        {!!delta?.value && (
          <span className={cn('font-medium', delta.isGood ? 'text-success' : 'text-destructive')}>
            <span aria-hidden>{delta.value > 0 ? '↑' : '↓'}</span>
            <span className="sr-only">{delta.value > 0 ? 'up' : 'down'}</span>{' '}
            {Math.abs(delta.value).toLocaleString()}{' '}
          </span>
        )}
        {caption}
      </p>
    </div>
  );
}
