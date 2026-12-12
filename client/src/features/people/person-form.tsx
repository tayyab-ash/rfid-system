import { useId } from 'react';
import { useForm, type FieldError as FormFieldError, type UseFormRegisterReturn } from 'react-hook-form';
import { toast } from 'sonner';
import { EditPanel } from '@/components/shared/edit-panel';
import { TextField } from '@/components/shared/text-field';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { LookupSelect } from '@/features/lookups/lookup-select';
import type { CustomField, PersonType } from '@/features/person-types/api';
import { useFormMutation } from '@/lib/api/use-form-mutation';
import { createPerson, updatePerson, useRefreshPeople, type Person, type PersonValues } from './api';
import { checkField, checkName, formatWithMask } from './field-rules';
import { INPUT_TYPES, LOOKUPS, visibleFields, type BuiltInField } from './fields';

/** Everything is text while editing. The API checks and converts it. */
type Values = { fullName: string; customFields: Record<string, string> } & Partial<Record<BuiltInField, string>>;

function toFormValue(value: unknown): string {
  if (value === true) return 'yes';
  if (value === false) return 'no';
  return value === null || value === undefined ? '' : String(value);
}

/** Formats at the end of the text only, so correcting the middle does not move the cursor. */
function withMask(registration: UseFormRegisterReturn, mask: string): UseFormRegisterReturn {
  return {
    ...registration,
    onChange: (event: { target: HTMLInputElement }) => {
      const input = event.target;
      if (input.selectionStart === input.value.length) input.value = formatWithMask(input.value, mask);
      return registration.onChange(event);
    },
  };
}

type PersonFormProps = {
  type: PersonType;
  /** Null to add someone new. */
  person: Person | null;
  onClose: () => void;
  onSaved?: (person: Person) => void;
};

/** A form that follows the person type: which fields, their names and what is required. */
export function PersonForm({ type, person, onClose, onSaved }: PersonFormProps) {
  const refresh = useRefreshPeople();
  const fields = visibleFields(type);
  const form = useForm<Values>({
    // Each field is checked when you leave it, then while you correct it
    mode: 'onTouched',
    defaultValues: {
      fullName: person?.fullName ?? '',
      ...Object.fromEntries(fields.map(({ field }) => [field, toFormValue(person?.[field])])),
      customFields: Object.fromEntries(
        type.customFields.map(({ key }) => [key, toFormValue(person?.customFields[key])]),
      ),
    },
  });
  const { errors } = form.formState;
  const required = (isRequired: boolean, label: string) => ({ required: isRequired && `${label} is required` });

  const save = useFormMutation({
    form,
    mutationFn: ({ fullName, customFields, ...values }: Values) => {
      const body: PersonValues = {
        fullName,
        identifier: values.identifier ?? '',
        ...Object.fromEntries(Object.entries(values).map(([field, value]) => [field, value || null])),
        customFields,
      };
      return person ? updatePerson(person.id, body) : createPerson(type.id, body);
    },
    onSuccess: (saved) => {
      toast.success(person ? 'Changes saved' : `${saved.fullName} added`);
      void refresh();
      onClose();
      onSaved?.(saved);
    },
  });
  const typeName = type.name.toLowerCase();

  return (
    <EditPanel
      title={person ? `Edit ${person.fullName}` : `Add ${/^[aeiou]/.test(typeName) ? 'an' : 'a'} ${typeName}`}
      submitLabel={person ? 'Save changes' : `Add ${typeName}`}
      isPending={save.isPending}
      error={save.formError}
      onSubmit={save.submit}
      onClose={onClose}
    >
      <TextField
        label="Full name"
        error={errors.fullName}
        registration={form.register('fullName', { ...required(true, 'Full name'), validate: checkName })}
      />
      {fields.map((setting) => {
        const { field, use, label, mask } = setting;
        const isRequired = use === 'required';
        const registration = form.register(field, {
          ...required(isRequired, label),
          validate: (value) => checkField(setting, value ?? ''),
        });
        const fullLabel = isRequired ? label : `${label} (optional)`;
        const lookup = LOOKUPS[field];
        if (lookup) {
          const currentId = person?.[field];
          return (
            <LookupSelect
              key={field}
              path={lookup.path}
              label={fullLabel}
              emptyLabel="None"
              current={currentId ? { id: currentId, name: String(person[lookup.name]) } : undefined}
              error={errors[field]}
              registration={registration}
            />
          );
        }
        return (
          <TextField
            key={field}
            label={fullLabel}
            type={INPUT_TYPES[field]}
            placeholder={mask?.replace(/#/g, '0') ?? undefined}
            error={errors[field]}
            registration={mask ? withMask(registration, mask) : registration}
          />
        );
      })}
      {type.customFields.map((custom) => (
        <CustomFieldInput
          key={custom.key}
          custom={custom}
          error={errors.customFields?.[custom.key]}
          registration={form.register(`customFields.${custom.key}`, required(custom.required, custom.label))}
        />
      ))}
    </EditPanel>
  );
}

type CustomFieldInputProps = {
  custom: CustomField;
  error: FormFieldError | undefined;
  registration: UseFormRegisterReturn;
};

function CustomFieldInput({ custom, error, registration }: CustomFieldInputProps) {
  const id = useId();
  const label = custom.required ? custom.label : `${custom.label} (optional)`;
  if (custom.type !== 'choice' && custom.type !== 'yes_no') {
    const inputType = { text: 'text', number: 'number', date: 'date' }[custom.type];
    return <TextField label={label} type={inputType} step="any" error={error} registration={registration} />;
  }
  const options =
    custom.type === 'choice'
      ? custom.options.map((option) => ({ value: option, text: option }))
      : [
          { value: 'yes', text: 'Yes' },
          { value: 'no', text: 'No' },
        ];
  return (
    <Field data-invalid={!!error}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <NativeSelect id={id} className="w-full" aria-invalid={!!error} {...registration}>
        <NativeSelectOption value="">Choose one</NativeSelectOption>
        {options.map(({ value, text }) => (
          <NativeSelectOption key={value} value={value}>
            {text}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <FieldError errors={[error]} />
    </Field>
  );
}
