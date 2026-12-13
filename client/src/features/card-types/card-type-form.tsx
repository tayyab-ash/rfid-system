import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import * as z from 'zod';
import { CheckRow } from '@/components/shared/check-row';
import { EditPanel } from '@/components/shared/edit-panel';
import { TextField } from '@/components/shared/text-field';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { useDesigns } from '@/features/designs/api';
import { usePersonTypes } from '@/features/person-types/api';
import { useFormMutation } from '@/lib/api/use-form-mutation';
import { saveCardType, useRefreshCardTypes, type CardType } from './api';

const schema = z.object({
  name: z.string().trim().min(1, 'Enter a name').max(60, 'Use at most 60 characters'),
  personTypeId: z.string().min(1, 'Choose who can get it'),
  designId: z.string(),
  reprintFee: z.string().regex(/^\d{1,8}(\.\d{1,2})?$/, 'Enter an amount, such as 500'),
  isActive: z.boolean(),
});
type Values = z.infer<typeof schema>;

export function CardTypeForm({ cardType, onClose }: { cardType: CardType | null; onClose: () => void }) {
  const refresh = useRefreshCardTypes();
  const { data: personTypes } = usePersonTypes();
  const { data: designs } = useDesigns();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    // `values` fills the selects in again once their choices have loaded
    values: {
      name: cardType?.name ?? '',
      personTypeId: cardType?.personTypeId ?? '',
      designId: cardType?.designId ?? '',
      reprintFee: String(cardType?.reprintFee ?? 0),
      isActive: cardType?.isActive ?? true,
    },
  });
  const { errors } = form.formState;
  const save = useFormMutation({
    form,
    mutationFn: (values: Values) =>
      saveCardType(cardType?.id, {
        ...values,
        designId: values.designId || null,
        reprintFee: Number(values.reprintFee),
      }),
    onSuccess: () => {
      toast.success(cardType ? 'Changes saved' : 'Card type added');
      void refresh();
      onClose();
    },
  });
  if (!personTypes || !designs) return null;

  return (
    <EditPanel
      title={cardType ? `Edit ${cardType.name}` : 'Add a card type'}
      submitLabel={cardType ? 'Save changes' : 'Add card type'}
      isPending={save.isPending}
      error={save.formError}
      onSubmit={save.submit}
      onClose={onClose}
    >
      <TextField label="Name" placeholder="Library card" error={errors.name} registration={form.register('name')} />
      <Field data-invalid={!!errors.personTypeId}>
        <FieldLabel htmlFor="personTypeId">Who can get it</FieldLabel>
        <NativeSelect
          id="personTypeId"
          className="w-full"
          aria-invalid={!!errors.personTypeId}
          {...form.register('personTypeId')}
        >
          <NativeSelectOption value="">Choose a person type</NativeSelectOption>
          {personTypes.map(({ id, pluralName }) => (
            <NativeSelectOption key={id} value={id}>
              {pluralName}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <FieldError errors={[errors.personTypeId]} />
      </Field>
      <Field data-invalid={!!errors.designId}>
        <FieldLabel htmlFor="designId">Design</FieldLabel>
        <NativeSelect id="designId" className="w-full" {...form.register('designId')}>
          <NativeSelectOption value="">No design yet</NativeSelectOption>
          {designs
            .filter(({ kind }) => kind === 'CARD')
            .map(({ id, name }) => (
              <NativeSelectOption key={id} value={id}>
                {name}
              </NativeSelectOption>
            ))}
        </NativeSelect>
        <FieldError errors={[errors.designId]} />
      </Field>
      <TextField
        label="Reprint fee"
        inputMode="decimal"
        hint="Not charged when the reprint is our own mistake. Use 0 for no fee."
        error={errors.reprintFee}
        registration={form.register('reprintFee')}
      />
      <Controller
        control={form.control}
        name="isActive"
        render={({ field }) => (
          <CheckRow
            label="Active"
            hint="Inactive types cannot be requested. Cards that exist keep working."
            checked={field.value}
            onChange={field.onChange}
          />
        )}
      />
    </EditPanel>
  );
}
