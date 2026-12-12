import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { FormAlert } from './form-alert';

type EditPanelProps = {
  title: string;
  description?: string;
  submitLabel: string;
  isPending: boolean;
  error: Error | null;
  onSubmit: React.SubmitEventHandler<HTMLFormElement>;
  onClose: () => void;
  children: React.ReactNode;
};

/** A side panel holding a form. Render it only while editing, so each opening starts fresh. */
export function EditPanel(props: EditPanelProps) {
  return (
    <Sheet open onOpenChange={(open) => !open && props.onClose()}>
      <SheetContent className="w-full data-[side=right]:w-full data-[side=right]:sm:max-w-md">
        <form noValidate onSubmit={props.onSubmit} className="flex min-h-0 flex-1 flex-col">
          <SheetHeader className="border-b">
            <SheetTitle className="text-base font-semibold">{props.title}</SheetTitle>
            <SheetDescription className={props.description ? undefined : 'sr-only'}>
              {props.description ?? props.title}
            </SheetDescription>
          </SheetHeader>
          <FieldGroup className="flex-1 gap-4 overflow-y-auto p-4">
            <FormAlert error={props.error} />
            {props.children}
          </FieldGroup>
          <SheetFooter className="flex-row justify-end border-t">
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
