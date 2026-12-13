import { useEffect, useEffectEvent, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  useForm,
  useWatch,
  type FieldError as FormFieldError,
  type UseFormRegisterReturn,
  type UseFormReturn,
} from 'react-hook-form';
import { toast } from 'sonner';
import { EditPanel } from '@/components/shared/edit-panel';
import { TextField } from '@/components/shared/text-field';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { useLookupOptions } from '@/features/lookups/api';
import { LookupSelect } from '@/features/lookups/lookup-select';
import type { CustomField, PersonType } from '@/features/person-types/api';
import { useFormMutation } from '@/lib/api/use-form-mutation';
import { newId } from '@/lib/new-id';
import { createPerson, updatePerson, useRefreshPeople, type Person, type PersonValues } from './api';
import { useDraftActions, type PersonDraft } from './drafts';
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
  /** For someone new: what was saved of an earlier try. */
  draft?: PersonDraft;
  onClose: () => void;
  onSaved?: (person: Person) => void;
};

/** Typing pauses this long before what was typed is kept as a draft. */
const DRAFT_PAUSE_MS = 1500;

/** A form that follows the person type: which fields, their names and what is required. */
export function PersonForm({ type, person, draft, onClose, onSaved }: PersonFormProps) {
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
      ...(draft?.values as Partial<Values> | undefined),
    },
  });
  const drafts = useDraftActions(type.id);
  const departments = useDepartmentPrograms(
    form,
    fields.some(({ field }) => field === 'departmentId'),
  );
  // Only someone new is kept as a draft. Changes to a saved person are not.
  const [draftId] = useState(() => (person ? null : (draft?.id ?? newId())));
  const [isDraftSaved, setDraftSaved] = useState(!!draft);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const keepDraft = async () => {
    clearTimeout(timer.current);
    if (!draftId || !hasContent(form.getValues())) return false;
    await drafts.save(draftId, form.getValues());
    setDraftSaved(true);
    return true;
  };
  const keepDraftSoon = useEffectEvent(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void keepDraft().catch(() => undefined), DRAFT_PAUSE_MS);
  });
  // Kept while typing, so closing the panel by mistake loses nothing
  useEffect(() => {
    if (!draftId) return;
    const subscription = form.watch(() => keepDraftSoon());
    return () => {
      subscription.unsubscribe();
      clearTimeout(timer.current);
    };
  }, [draftId, form]);
  const close = async () => {
    try {
      if (form.formState.isDirty && (await keepDraft())) toast.info('Kept as a draft. Open it again under Drafts.');
    } catch {
      toast.error('The draft could not be saved.');
    }
    onClose();
  };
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
      clearTimeout(timer.current);
      if (draftId && isDraftSaved) void drafts.remove(draftId);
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
      onClose={() => void close()}
      extraActions={
        draftId && (
          <>
            <Button type="button" variant="ghost" onClick={() => void close()}>
              Save draft
            </Button>
            {isDraftSaved && (
              <Button
                type="button"
                variant="ghost"
                className="text-destructive"
                onClick={() => {
                  clearTimeout(timer.current);
                  void drafts.remove(draftId).then(() => toast.success('Draft deleted'));
                  onClose();
                }}
              >
                Delete draft
              </Button>
            )}
          </>
        )
      }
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
          validate: (value) => departments.checkProgram(field, value) ?? checkField(setting, value ?? ''),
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
              emptyLabel={field === 'programId' && departments.isProgramLocked ? 'Choose a department first' : 'None'}
              current={currentId ? { id: currentId, name: String(person[lookup.name]) } : undefined}
              error={errors[field]}
              registration={departments.connect(field, registration)}
              filter={field === 'programId' ? departments.fitsProgram : undefined}
              disabled={field === 'programId' && departments.isProgramLocked}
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

/** Whether anything was typed that is worth keeping. */
function hasContent({ customFields, ...values }: Values): boolean {
  return [...Object.values(values), ...Object.values(customFields)].some((value) => !!value?.trim());
}

/**
 * Keeps the program within the department: a program is chosen after the
 * department, only from its programs, and changing the department clears a
 * program of another one. The API checks the same.
 */
function useDepartmentPrograms(form: UseFormReturn<Values>, hasDepartment: boolean) {
  const { data: programs } = useLookupOptions('programs');
  const chosen = useWatch({ control: form.control, name: 'departmentId' });
  const departmentOf = (programId: string | undefined) =>
    programs?.find(({ id }) => id === programId)?.departmentId ?? null;

  const connect = (field: BuiltInField, registration: UseFormRegisterReturn): UseFormRegisterReturn => {
    if (!hasDepartment || (field !== 'programId' && field !== 'departmentId')) return registration;
    return {
      ...registration,
      onChange: async (event) => {
        const result = await registration.onChange(event);
        if (field === 'departmentId') {
          const department = String(event.target.value);
          const program = form.getValues('programId');
          const home = departmentOf(program);
          if (program && (!department || (home && home !== department))) {
            form.setValue('programId', '', { shouldDirty: true, shouldValidate: true });
          }
        }
        return result;
      },
    };
  };
  return {
    connect,
    isProgramLocked: hasDepartment && !chosen,
    fitsProgram: (program: { departmentId?: string | null }) =>
      !hasDepartment || !program.departmentId || program.departmentId === chosen,
    checkProgram: (field: BuiltInField, value: string | undefined) =>
      field === 'programId' && hasDepartment && !!value && !form.getValues('departmentId')
        ? 'Choose a department first'
        : undefined,
  };
}
