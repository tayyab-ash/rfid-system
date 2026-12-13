import { useId } from 'react';
import type { FieldError as FormFieldError, UseFormRegisterReturn } from 'react-hook-form';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { useLookupOptions, type LookupItem, type LookupPath } from './api';

type LookupSelectProps = {
  path: LookupPath;
  label: string;
  /** Text of the empty choice, such as "No department". */
  emptyLabel: string;
  /** The saved choice. It stays available even if it is inactive by now. */
  current?: { id: string; name: string };
  error?: FormFieldError;
  registration: UseFormRegisterReturn;
  /** Which entries may be chosen, such as the programs of one department. */
  filter?: (option: LookupItem) => boolean;
  /** Says why, through the empty choice. */
  disabled?: boolean;
};

/** Chooses one active entry of a managed list. */
export function LookupSelect({
  path,
  label,
  emptyLabel,
  current,
  error,
  registration,
  filter,
  disabled,
}: LookupSelectProps) {
  const id = useId();
  const { data } = useLookupOptions(path);
  const options = (data ?? []).filter((option) => !filter || filter(option));
  const isCurrentMissing = current && !options.some((option) => option.id === current.id);

  return (
    <Field data-invalid={!!error}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <NativeSelect
        id={id}
        className="w-full"
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
        {...registration}
        disabled={disabled}
      >
        <NativeSelectOption value="">{emptyLabel}</NativeSelectOption>
        {isCurrentMissing && <NativeSelectOption value={current.id}>{current.name}</NativeSelectOption>}
        {options.map((option) => (
          <NativeSelectOption key={option.id} value={option.id}>
            {option.name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <FieldError id={`${id}-error`} errors={[error]} />
    </Field>
  );
}
