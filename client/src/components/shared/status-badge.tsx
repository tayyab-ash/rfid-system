import { cn } from '@/lib/utils';

const TONES = {
  success: 'text-success before:bg-success',
  warning: 'text-warning before:bg-warning',
  info: 'text-primary before:bg-primary',
  danger: 'text-destructive before:bg-destructive',
  neutral: 'text-muted-foreground before:bg-muted-foreground',
};

/** A dot and a word, so the meaning never depends on color alone. */
export function StatusBadge({ tone, children }: { tone: keyof typeof TONES; children: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 font-medium before:size-1.5 before:shrink-0 before:rounded-full',
        TONES[tone],
      )}
    >
      {children}
    </span>
  );
}
