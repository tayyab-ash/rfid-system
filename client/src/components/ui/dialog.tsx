import { Dialog as DialogPrimitive } from '@base-ui/react/dialog';
import { XIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type DialogProps = {
  title: string;
  description?: string;
  size?: 'md' | 'lg';
  onClose: () => void;
  children: React.ReactNode;
};

/**
 * A window for a task, such as an import. Render it only while open. A
 * click beside it does not close it, so no work is lost by accident.
 */
function Dialog({ title, description, size = 'lg', onClose, children }: DialogProps) {
  return (
    <DialogPrimitive.Root open disablePointerDismissal onOpenChange={(open) => !open && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Backdrop className="fixed inset-0 z-50 bg-black/30" />
        <DialogPrimitive.Popup
          className={cn(
            'bg-popover text-popover-foreground shadow-floating fixed inset-x-4 top-1/2 z-50 mx-auto flex max-h-[calc(100svh-2rem)] -translate-y-1/2 flex-col rounded-lg border outline-none',
            size === 'lg' ? 'max-w-4xl' : 'max-w-xl',
          )}
        >
          <div className="flex items-start justify-between gap-4 border-b px-6 py-4">
            <div>
              <DialogPrimitive.Title className="text-lg font-semibold">{title}</DialogPrimitive.Title>
              {description && (
                <DialogPrimitive.Description className="text-muted-foreground text-xs">
                  {description}
                </DialogPrimitive.Description>
              )}
            </div>
            <DialogPrimitive.Close render={<Button variant="ghost" size="icon-sm" aria-label="Close" />}>
              <XIcon />
            </DialogPrimitive.Close>
          </div>
          <div className="min-h-0 overflow-y-auto p-6">{children}</div>
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

export { Dialog };
