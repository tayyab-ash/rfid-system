import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import { FormAlert } from './form-alert';

type EditPanelProps = {
  title: string;
  description?: string;
  submitLabel: string;
  isPending: boolean;
  error: Error | null;
  /** Buttons at the start of the footer, such as "Save draft". */
  extraActions?: React.ReactNode;
  /** For content that needs room, such as code. */
  isWide?: boolean;
  onSubmit: React.SubmitEventHandler<HTMLFormElement>;
  onClose: () => void;
  children: React.ReactNode;
};

/** A side panel holding a form. Render it only while editing, so each opening starts fresh. */
export function EditPanel(props: EditPanelProps) {
  return (
    <Sheet open onOpenChange={(open) => !open && props.onClose()}>
      <SheetContent
        className={cn(
          'w-full data-[side=right]:w-full',
          props.isWide ? 'data-[side=right]:sm:max-w-3xl' : 'data-[side=right]:sm:max-w-md',
        )}
      >
        <form noValidate onSubmit={props.onSubmit} className="flex min-h-0 flex-1 flex-col">
          <SheetHeader className="border-b px-6">
            <SheetTitle className="text-lg font-semibold">{props.title}</SheetTitle>
            <SheetDescription className={props.description ? undefined : 'sr-only'}>
              {props.description ?? props.title}
            </SheetDescription>
          </SheetHeader>
          <FieldGroup className="flex-1 gap-5 overflow-y-auto p-6">
            <FormAlert error={props.error} />
            {props.children}
          </FieldGroup>
          <SheetFooter className="flex-row justify-end gap-3 border-t px-6">
            {props.extraActions && <div className="me-auto flex gap-2">{props.extraActions}</div>}
            <Button type="button" variant="outline" onClick={props.onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={props.isPending}>
              {props.isPending ? 'Saving…' : props.submitLabel}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
