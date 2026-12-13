import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { EditPanel } from '@/components/shared/edit-panel';
import { TextField } from '@/components/shared/text-field';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { useFormMutation } from '@/lib/api/use-form-mutation';
import { overrideCard, useRefreshCards, type Card } from './api';
import { STATUS_OPTIONS } from './card-labels';

type Values = { status: Card['status'] | ''; reason: string };

export function CorrectStatusForm({ card, onClose }: { card: Card; onClose: () => void }) {
  const refresh = useRefreshCards();
  const form = useForm<Values>({ defaultValues: { status: '', reason: '' } });
  const { errors } = form.formState;
  const save = useFormMutation({
    form,
    mutationFn: ({ status, reason }: Values) => overrideCard(card.id, { status: status as Card['status'], reason }),
    onSuccess: () => {
      toast.success('Status corrected');
      void refresh();
      onClose();
    },
  });
  return (
    <EditPanel
      title="Correct the status"
      description="Only for fixing mistakes. The change and your reason are kept in the history."
      submitLabel="Correct status"
      isPending={save.isPending}
      error={save.formError}
      onSubmit={save.submit}
      onClose={onClose}
    >
      <Field data-invalid={!!errors.status}>
        <FieldLabel htmlFor="status">New status</FieldLabel>
        <NativeSelect
          id="status"
          className="w-full"
          aria-invalid={!!errors.status}
          {...form.register('status', { required: 'Choose a status' })}
        >
          <NativeSelectOption value="">Choose a status</NativeSelectOption>
          {STATUS_OPTIONS.filter(({ value }) => value !== card.status).map(({ value, label }) => (
            <NativeSelectOption key={value} value={value}>
              {label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <FieldError errors={[errors.status]} />
        <FieldDescription>
          Going back to “Needs RFID” removes the RFID number, so a wrong one can be assigned again.
        </FieldDescription>
      </Field>
      <TextField
        label="Reason"
        error={errors.reason}
        registration={form.register('reason', { required: 'Enter a reason' })}
      />
    </EditPanel>
  );
}
