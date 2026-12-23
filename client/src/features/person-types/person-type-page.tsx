import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import {
  Controller,
  useFieldArray,
  useForm,
  useFormState,
  useWatch,
  type FieldError as FieldErrorType,
  type UseFormReturn,
} from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import * as z from 'zod';
import { CheckRow } from '@/components/shared/check-row';
import { FormAlert } from '@/components/shared/form-alert';
import { PageHeader } from '@/components/shared/page-header';
import { ErrorState, MessageState } from '@/components/shared/states';
import { TextField } from '@/components/shared/text-field';
import { Button, buttonVariants } from '@/components/ui/button';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useFormMutation } from '@/lib/api/use-form-mutation';
import { savePersonType, usePersonTypes, useRefreshPersonTypes, type FieldSetting, type PersonType } from './api';
import { DEFAULT_FIELDS, FIELD_PURPOSE } from './default-fields';

const label = z.string().trim().min(1, 'Enter a name').max(60, 'Use at most 60 characters');

const schema = z.object({
  name: z.string().trim().min(1, 'Enter a name').max(40, 'Use at most 40 characters'),
  pluralName: z.string().trim().min(1, 'Enter the plural').max(40, 'Use at most 40 characters'),
  isActive: z.boolean(),
  hasPortal: z.boolean(),
  fields: z.array(
    z.object({
      field: z.custom<FieldSetting['field']>(),
      use: z.enum(['hidden', 'optional', 'required']),
      label,
      mask: z.string().regex(/^([\s\-/.]*#[#\s\-/.]*)?$/, 'Use # for each digit, such as #####-#######-#'),
    }),
  ),
  customFields: z.array(
    z
      .object({
        /** Empty until saved; then it never changes, because values are stored under it. */
        key: z.string(),
        label,
        type: z.enum(['text', 'number', 'date', 'choice', 'yes_no']),
        required: z.boolean(),
        /** One choice per comma */
        options: z.string(),
      })
      .refine(({ type, options }) => type !== 'choice' || splitOptions(options).length > 0, {
        path: ['options'],
        message: 'Add at least one choice',
      }),
  ),
});
type Values = z.infer<typeof schema>;

const splitOptions = (text: string): string[] => [
  ...new Set(
    text
      .split(',')
      .map((option) => option.trim())
      .filter(Boolean),
  ),
];

const CUSTOM_TYPES = [
  { value: 'text', label: 'Text' },
  { value: 'number', label: 'Number' },
  { value: 'date', label: 'Date' },
  { value: 'choice', label: 'Choice from a list' },
  { value: 'yes_no', label: 'Yes or no' },
];

/** A storage key made from the label, different from the ones in use. */
function makeKey(text: string, taken: Set<string>): string {
  const base =
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^[^a-z]+|_+$/g, '')
      .slice(0, 30) || 'field';
  let key = base;
  for (let count = 2; taken.has(key); count += 1) key = `${base}_${count}`;
  taken.add(key);
  return key;
}

export function PersonTypePage() {
  const { id } = useParams();
  const types = usePersonTypes();
  if (types.isPending) return <Skeleton className="h-96" />;
  if (types.isLoadingError) return <ErrorState error={types.error} onRetry={() => void types.refetch()} />;
  const type = types.data?.find((item) => item.id === id);
  if (id !== 'new' && !type) return <MessageState title="Page not found" description="It may have been deleted." />;
  return <Editor key={id} type={type ?? null} />;
}

function Editor({ type }: { type: PersonType | null }) {
  const navigate = useNavigate();
  const refresh = useRefreshPersonTypes();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: type?.name ?? '',
      pluralName: type?.pluralName ?? '',
      isActive: type?.isActive ?? true,
      hasPortal: type?.hasPortal ?? false,
      fields: (type?.fields ?? DEFAULT_FIELDS).map((field) => ({ ...field, mask: field.mask ?? '' })),
      customFields: (type?.customFields ?? []).map((field) => ({ ...field, options: field.options.join(', ') })),
    },
  });
  const { errors } = form.formState;
  const save = useFormMutation({
    form,
    mutationFn: (values: Values) => {
      const taken = new Set(values.customFields.map(({ key }) => key).filter(Boolean));
      return savePersonType(type?.id, {
        ...values,
        fields: values.fields.map((field) => ({ ...field, mask: field.mask || null })),
        customFields: values.customFields.map((field) => ({
          ...field,
          key: field.key || makeKey(field.label, taken),
          options: field.type === 'choice' ? splitOptions(field.options) : [],
        })),
      });
    },
    onSuccess: async () => {
      toast.success(type ? 'Changes saved' : 'Person type added');
      await refresh();
      return navigate('/person-types');
    },
  });

  return (
    <form noValidate onSubmit={save.submit}>
      <PageHeader
        title={type ? type.pluralName : 'Add a person type'}
        description="Changes apply to forms, lists and imports at once. Details already recorded are kept."
        actions={
          <>
            <Link to="/person-types" className={buttonVariants({ variant: 'outline' })}>
              Cancel
            </Link>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? 'Saving…' : type ? 'Save changes' : 'Add person type'}
            </Button>
          </>
        }
      />
      <div className="max-w-5xl space-y-8">
        <FormAlert error={save.formError} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Name for one"
            placeholder="Visitor"
            error={errors.name}
            registration={form.register('name')}
          />
          <TextField
            label="Name for several"
            placeholder="Visitors"
            error={errors.pluralName}
            registration={form.register('pluralName')}
          />
          <Controller
            control={form.control}
            name="isActive"
            render={({ field }) => (
              <CheckRow
                label="Active"
                hint="Inactive types disappear from the menu. Their people are kept."
                checked={field.value}
                onChange={field.onChange}
              />
            )}
          />
          <Controller
            control={form.control}
            name="hasPortal"
            render={({ field }) => (
              <CheckRow
                label="Self-service portal"
                hint={`At ${window.location.origin}/my they see their card, report it lost, request a reprint and send a photo. They also get an email at each step of their card. They sign in with the email address on record, so check that these are correct.`}
                checked={field.value}
                onChange={field.onChange}
              />
            )}
          />
        </div>
        <BuiltInFields form={form} />
        <CustomFields form={form} />
      </div>
    </form>
  );
}

// Errors come from useFormState, not form.formState: `form` never changes, so
// the React Compiler would keep showing the first errors it saw.

function BuiltInFields({ form }: { form: UseFormReturn<Values> }) {
  const { fields } = useFieldArray({ control: form.control, name: 'fields' });
  const { errors: formErrors } = useFormState({ control: form.control });
  return (
    <section aria-labelledby="built-in-heading">
      <h2 id="built-in-heading" className="text-lg font-semibold">
        Standard fields
      </h2>
      <p className="text-muted-foreground mb-3 text-xs">
        Rename them to match your own words. Everyone also has a name.
      </p>
      <div className="panel">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Name</TableHead>
              <TableHead>What it is</TableHead>
              <TableHead>Use</TableHead>
              <TableHead>Number layout</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {fields.map(({ id, field }, index) => {
              const errors = formErrors.fields?.[index];
              return (
                <TableRow key={id} className="align-top hover:bg-transparent">
                  <TableCell>
                    <Input
                      aria-label={`Name of ${FIELD_PURPOSE[field]}`}
                      aria-invalid={!!errors?.label}
                      className="min-w-40"
                      {...form.register(`fields.${index}.label`)}
                    />
                    <FieldError errors={[errors?.label]} />
                  </TableCell>
                  <TableCell className="text-muted-foreground px-3 py-3.5">{FIELD_PURPOSE[field]}</TableCell>
                  <TableCell>
                    {field === 'identifier' ? (
                      <span className="block py-1.5">Always required</span>
                    ) : (
                      <NativeSelect
                        aria-label={`Use of ${FIELD_PURPOSE[field]}`}
                        className="w-32"
                        {...form.register(`fields.${index}.use`)}
                      >
                        <NativeSelectOption value="hidden">Hidden</NativeSelectOption>
                        <NativeSelectOption value="optional">Optional</NativeSelectOption>
                        <NativeSelectOption value="required">Required</NativeSelectOption>
                      </NativeSelect>
                    )}
                  </TableCell>
                  <TableCell>
                    {field === 'nationalId' && (
                      <>
                        <Input
                          aria-label="Layout of the national ID"
                          aria-invalid={!!errors?.mask}
                          placeholder="#####-#######-#"
                          className="min-w-40"
                          {...form.register(`fields.${index}.mask`)}
                        />
                        <FieldError errors={[errors?.mask]} />
                      </>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </section>
  );
}

function CustomFields({ form }: { form: UseFormReturn<Values> }) {
  const { fields, append, remove, move } = useFieldArray({ control: form.control, name: 'customFields' });
  const { errors: formErrors } = useFormState({ control: form.control });
  return (
    <section aria-labelledby="custom-heading">
      <h2 id="custom-heading" className="text-lg font-semibold">
        Your own fields
      </h2>
      <p className="text-muted-foreground mb-3 text-xs">Anything else you want to record, such as a blood group.</p>
      <div className="space-y-3">
        {fields.map(({ id }, index) => {
          const errors = formErrors.customFields?.[index];
          return (
            <fieldset key={id} className="panel flex flex-wrap items-start gap-3 p-3">
              <legend className="sr-only">Field {index + 1}</legend>
              <div className="min-w-48 flex-1">
                <TextField
                  label="Name"
                  error={errors?.label}
                  registration={form.register(`customFields.${index}.label`)}
                />
              </div>
              <Field className="w-44">
                <FieldLabel htmlFor={`${id}-type`}>Type</FieldLabel>
                <NativeSelect id={`${id}-type`} className="w-full" {...form.register(`customFields.${index}.type`)}>
                  {CUSTOM_TYPES.map((option) => (
                    <NativeSelectOption key={option.value} value={option.value}>
                      {option.label}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </Field>
              <ChoiceOptions form={form} index={index} error={errors?.options} />
              <div className="pt-6">
                <Controller
                  control={form.control}
                  name={`customFields.${index}.required`}
                  render={({ field }) => <CheckRow label="Required" checked={field.value} onChange={field.onChange} />}
                />
              </div>
              <div className="flex gap-1 pt-5.5">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Move up"
                  disabled={index === 0}
                  onClick={() => move(index, index - 1)}
                >
                  <ArrowUp />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Move down"
                  disabled={index === fields.length - 1}
                  onClick={() => move(index, index + 1)}
                >
                  <ArrowDown />
                </Button>
                <Button type="button" variant="ghost" size="icon" aria-label="Remove" onClick={() => remove(index)}>
                  <Trash2 />
                </Button>
              </div>
            </fieldset>
          );
        })}
        <Button
          type="button"
          variant="outline"
          disabled={fields.length >= 30}
          onClick={() => append({ key: '', label: '', type: 'text', required: false, options: '' })}
        >
          <Plus /> Add field
        </Button>
      </div>
    </section>
  );
}

type ChoiceOptionsProps = { form: UseFormReturn<Values>; index: number; error: FieldErrorType | undefined };

function ChoiceOptions({ form, index, error }: ChoiceOptionsProps) {
  const type = useWatch({ control: form.control, name: `customFields.${index}.type` });
  if (type !== 'choice') return null;
  return (
    <div className="min-w-56 flex-1">
      <TextField
        label="Choices"
        placeholder="A+, A-, B+, B-"
        hint="Separate them with commas."
        error={error}
        registration={form.register(`customFields.${index}.options`)}
      />
    </div>
  );
}
