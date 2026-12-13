import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { EditPanel } from '@/components/shared/edit-panel';
import { TextField } from '@/components/shared/text-field';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { useCardTypes } from '@/features/card-types/api';
import type { Person } from '@/features/people/api';
import { useFormMutation } from '@/lib/api/use-form-mutation';
import { daysAgo, formatDate } from '@/lib/format';
import { requestCard, useRefreshCards, type Card } from './api';
import { checkValidity, formatMoney, isInProgress, PRIORITY_OPTIONS, REPRINT_CAUSES, sessionEnd } from './card-labels';

type Values = {
  cardTypeId: string;
  priority: Card['priority'];
  reprintCause: NonNullable<Card['reprintCause']> | '';
  validTill: string;
  notes: string;
};

type RequestCardFormProps = {
  person: Person;
  /** All cards of this person, which decide whether this is a reprint. */
  cards: Card[];
  onClose: () => void;
};

export function RequestCardForm({ person, cards, onClose }: RequestCardFormProps) {
  const refresh = useRefreshCards();
  const { data } = useCardTypes();
  const cardTypes = (data ?? []).filter((type) => type.isActive && type.personTypeId === person.typeId);
  const lastDay = sessionEnd(person.sessionName);
  const form = useForm<Values>({
    defaultValues: {
      cardTypeId: '',
      priority: 'NORMAL',
      reprintCause: '',
      notes: '',
      validTill: suggestedValidity(person.validTill, lastDay),
    },
  });
  const { errors } = form.formState;
  const [cardTypeId, reprintCause] = useWatch({ control: form.control, name: ['cardTypeId', 'reprintCause'] });
  const cardType = cardTypes.find(({ id }) => id === cardTypeId);
  const earlier = cards.filter((card) => card.cardType.id === cardTypeId && card.status !== 'CANCELLED');
  const isReprint = earlier.length > 0;

  const save = useFormMutation({
    form,
    mutationFn: (values: Values) =>
      requestCard({
        personId: person.id,
        cardTypeId: values.cardTypeId,
        priority: values.priority,
        validTill: values.validTill,
        reprintCause: isReprint ? values.reprintCause || null : null,
        notes: values.notes,
      }),
    onSuccess: ({ voucher }) => {
      toast.success(
        voucher
          ? `Reprint requested. It can be printed once ${formatMoney(voucher)} is paid (${voucher.number}).`
          : 'Card requested. It is now in the print queue.',
      );
      void refresh();
      onClose();
    },
  });

  return (
    <EditPanel
      title={`Request a card for ${person.fullName}`}
      submitLabel={isReprint ? 'Request reprint' : 'Request card'}
      isPending={save.isPending}
      error={save.formError}
      onSubmit={save.submit}
      onClose={onClose}
    >
      <Field data-invalid={!!errors.cardTypeId}>
        <FieldLabel htmlFor="cardTypeId">Card type</FieldLabel>
        <NativeSelect
          id="cardTypeId"
          className="w-full"
          aria-invalid={!!errors.cardTypeId}
          {...form.register('cardTypeId', { required: 'Choose a card type' })}
        >
          <NativeSelectOption value="">Choose a card type</NativeSelectOption>
          {cardTypes.map((type) => {
            const isBusy = cards.some((card) => card.cardType.id === type.id && isInProgress(card));
            return (
              <NativeSelectOption key={type.id} value={type.id} disabled={isBusy}>
                {type.name}
                {isBusy && ' (already on its way)'}
              </NativeSelectOption>
            );
          })}
        </NativeSelect>
        <FieldError errors={[errors.cardTypeId]} />
      </Field>
      {isReprint && cardType && (
        <>
          <Field data-invalid={!!errors.reprintCause}>
            <FieldLabel htmlFor="reprintCause">Why is a reprint needed?</FieldLabel>
            <NativeSelect
              id="reprintCause"
              className="w-full"
              aria-invalid={!!errors.reprintCause}
              {...form.register('reprintCause', { required: 'Choose a reason' })}
            >
              <NativeSelectOption value="">Choose a reason</NativeSelectOption>
              {Object.entries(REPRINT_CAUSES).map(([value, label]) => (
                <NativeSelectOption key={value} value={value}>
                  {label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
            <FieldError errors={[errors.reprintCause]} />
          </Field>
          <p className="bg-muted rounded-md px-3 py-2 text-xs">
            The earlier card stops working.{' '}
            {cardType.reprintFee > 0 && reprintCause !== 'INSTITUTION'
              ? `A voucher for ${cardType.reprintFee.toLocaleString()} is made, and the card is printed after payment.`
              : 'There is no fee.'}
          </p>
        </>
      )}
      <TextField
        label="Valid till"
        type="date"
        min={daysAgo(0)}
        max={lastDay ?? undefined}
        hint={
          lastDay
            ? `The last day the card opens the gate. At most ${formatDate(lastDay)}, when session ${person.sessionName} ends.`
            : 'The last day the card opens the gate.'
        }
        error={errors.validTill}
        registration={form.register('validTill', {
          required: 'Choose until when the card is valid',
          validate: (value) => checkValidity(value, lastDay),
        })}
      />
      <Field>
        <FieldLabel htmlFor="priority">Priority</FieldLabel>
        <NativeSelect id="priority" className="w-full" {...form.register('priority')}>
          {PRIORITY_OPTIONS.map(({ value, label }) => (
            <NativeSelectOption key={value} value={value}>
              {label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
      <TextField label="Notes (optional)" error={errors.notes} registration={form.register('notes')} />
    </EditPanel>
  );
}

/** The person's own date or the end of their session, whichever is first, if not already past. */
function suggestedValidity(personDate: string | null, sessionLastDay: string | null): string {
  const dates = [personDate, sessionLastDay].filter((date): date is string => !!date).sort();
  return dates[0] && dates[0] >= daysAgo(0) ? dates[0] : '';
}
