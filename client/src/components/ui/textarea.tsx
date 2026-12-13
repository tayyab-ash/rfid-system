import { cn } from '@/lib/utils';

function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        'border-input bg-card aria-invalid:border-destructive w-full min-w-0 rounded-md border px-3 py-2 text-sm disabled:opacity-50',
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };
