import { Badge } from '@/components/ui/badge';

const VARIANTS = {
  success: 'success',
  warning: 'warning',
  info: 'info',
  danger: 'destructive',
  neutral: 'secondary',
} as const;

/** A tinted word with a dot. The meaning is in the word, never in the color alone. */
export function StatusBadge({ tone, children }: { tone: keyof typeof VARIANTS; children: string }) {
  return (
    <Badge
      variant={VARIANTS[tone]}
      className="gap-1.5 before:size-1.5 before:shrink-0 before:rounded-full before:bg-current"
    >
      {children}
    </Badge>
  );
}
