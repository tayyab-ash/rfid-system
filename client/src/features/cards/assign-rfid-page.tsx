import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { FormAlert } from '@/components/shared/form-alert';
import { PageHeader } from '@/components/shared/page-header';
import { TextField } from '@/components/shared/text-field';
import { Button } from '@/components/ui/button';
import { useFormMutation } from '@/lib/api/use-form-mutation';
import { assignRfid, useRefreshCards, type Card } from './api';
import { CurrentCard } from './current-card';
import { WorkQueue } from './work-queue';

export function AssignRfidPage() {
  return (
    <>
      <PageHeader
        title="Assign RFID numbers"
        description="Take the printed card shown here and hold it to the reader. The next card follows by itself."
      />
      <WorkQueue
        status="PRINTED"
        searchLabel="Search name, ID or card"
        empty={{ title: 'All printed cards have a number', description: 'Newly printed cards appear here.' }}
      >
        {(card, onDone) => (
          <CurrentCard card={card}>
            <AssignForm card={card} onDone={onDone} />
          </CurrentCard>
        )}
      </WorkQueue>
    </>
  );
}

function AssignForm({ card, onDone }: { card: Card; onDone: () => void }) {
  const refresh = useRefreshCards();
  const form = useForm({ defaultValues: { rfidNumber: '' } });
  const assign = useFormMutation({
    form,
    mutationFn: (values) => assignRfid(card.id, values),
    onSuccess: (saved) => {
      toast.success(`${saved.rfidNumber} assigned to ${saved.person.fullName}`);
      onDone();
      void refresh();
    },
  });
  return (
    // A USB reader types the number and presses Enter, which submits the form
    <form
      noValidate
      onSubmit={(event) => {
        // Selected, so after a refusal the next scan replaces this one
        form.setFocus('rfidNumber', { shouldSelect: true });
        void assign.submit(event);
      }}
      className="max-w-sm space-y-3"
    >
      <FormAlert error={assign.formError} />
      <TextField
        label="RFID number"
        autoFocus
        autoComplete="off"
        className="h-11 text-base tracking-wide uppercase"
        hint="Click here if the reader does not react."
        readOnly={assign.isPending}
        error={form.formState.errors.rfidNumber}
        registration={form.register('rfidNumber', { required: 'Scan the card' })}
      />
      <Button type="submit" size="lg" disabled={assign.isPending}>
        {assign.isPending ? 'Saving…' : 'Assign and continue'}
      </Button>
    </form>
  );
}
