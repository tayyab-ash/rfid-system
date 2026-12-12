import { useId } from 'react';
import type { FieldError as FormFieldError, UseFormRegisterReturn } from 'react-hook-form';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';

type TextFieldProps = Omit<React.ComponentProps<typeof Input>, 'name' | 'id'> & {
  label: string;
  hint?: string;
  error: FormFieldError | undefined;
  registration: UseFormRegisterReturn;
};

/** A labelled text input with its hint and error, connected for screen readers. */
export function TextField({ label, hint, error, registration, ...input }: TextFieldProps) {
  const id = useId();
  return (
    <Field data-invalid={!!error}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        id={id}
        aria-invalid={!!error}
        aria-describedby={error || hint ? `${id}-note` : undefined}
        {...input}
        {...registration}
      />
      <div id={`${id}-note`} className="empty:hidden">
        {error ? <FieldError errors={[error]} /> : hint && <FieldDescription>{hint}</FieldDescription>}
      </div>
    </Field>
  );
}
