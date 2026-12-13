import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { FormAlert } from '@/components/shared/form-alert';
import { PageHeader } from '@/components/shared/page-header';
import { TextField } from '@/components/shared/text-field';
import { Button } from '@/components/ui/button';
import { Field, FieldLabel } from '@/components/ui/field';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { usePersonTypes } from '@/features/person-types/api';
import { useFormMutation } from '@/lib/api/use-form-mutation';
import { deliverCard, useRefreshCards, type Card } from './api';
import { CurrentCard } from './current-card';
import { WorkQueue } from './work-queue';

export function DeliveryPage() {
  return (
    <>
      <PageHeader
        title="Delivery"
        description="Find the person or scan their new card, then check who they are before you hand it over."
      />
      <WorkQueue
        status="ASSIGNED"
        searchLabel="Scan the card, or search a name or ID"
        startsWithSearch
        empty={{ title: 'No cards to hand over', description: 'Cards appear here once they have an RFID number.' }}
      >
        {(card, onDone) => (
          <CurrentCard card={card}>
            <DeliverForm card={card} onDone={onDone} />
          </CurrentCard>
        )}
      </WorkQueue>
    </>
  );
}

type Values = { proof: 'identifier' | 'nationalId'; value: string; notes: string };

function DeliverForm({ card, onDone }: { card: Card; onDone: () => void }) {
  const refresh = useRefreshCards();
  const { data: types } = usePersonTypes();
  const fields = types?.find(({ id }) => id === card.person.typeId)?.fields ?? [];
  const labelOf = (field: Values['proof']) => fields.find((setting) => setting.field === field)?.label ?? 'Number';

  const form = useForm<Values>({ defaultValues: { proof: 'identifier', value: '', notes: '' } });
  const { errors } = form.formState;
  const proof = useWatch({ control: form.control, name: 'proof' });
  const deliver = useFormMutation({
    form,
    mutationFn: (values: Values) => deliverCard(card.id, values),
    onSuccess: (saved) => {
      toast.success(`Card handed to ${saved.person.fullName}`);
      onDone();
      void refresh();
    },
  });
  return (
    <form noValidate onSubmit={deliver.submit} className="max-w-sm space-y-4">
      <FormAlert error={deliver.formError} />
      <Field>
        <FieldLabel htmlFor="proof">What did they show?</FieldLabel>
        <NativeSelect id="proof" className="w-full" {...form.register('proof')}>
          <NativeSelectOption value="identifier">{labelOf('identifier')}</NativeSelectOption>
          <NativeSelectOption value="nationalId">{labelOf('nationalId')}</NativeSelectOption>
        </NativeSelect>
      </Field>
      <TextField
        label={labelOf(proof)}
        autoComplete="off"
        hint="Type it from their document, not from this screen."
        error={errors.value}
        registration={form.register('value', { required: 'Enter the number' })}
      />
      <TextField label="Note (optional)" error={errors.notes} registration={form.register('notes')} />
      <Button type="submit" size="lg" disabled={deliver.isPending}>
        {deliver.isPending ? 'Saving…' : 'Confirm delivery'}
      </Button>
    </form>
  );
}
