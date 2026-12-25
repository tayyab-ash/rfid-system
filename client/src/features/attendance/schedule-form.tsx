import { useId } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import * as z from 'zod';
import { CheckRow } from '@/components/shared/check-row';
import { EditPanel } from '@/components/shared/edit-panel';
import { TextField } from '@/components/shared/text-field';
import { toggleValue } from '@/components/shared/toggle-value';
import { Field, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet } from '@/components/ui/field';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import type { PersonType } from '@/features/person-types/api';
import { useFormMutation } from '@/lib/api/use-form-mutation';
import { daysAgo } from '@/lib/format';
import { saveSchedule, useRefreshAttendance, type Schedule } from './api';
import { WEEKDAYS } from './attendance-labels';

const schema = z.object({
  typeId: z.string().min(1, 'Choose a person type'),
  startsOn: z.string().min(1, 'Choose a day'),
  weekdays: z.array(z.number()),
  startTime: z.string().min(1, 'Enter a time'),
  graceMinutes: z
    .number('Enter a number')
    .int('Enter a whole number')
    .min(0, 'Use 0 or more')
    .max(240, 'Use at most 240 minutes'),
});
type Values = z.infer<typeof schema>;

type ScheduleFormProps = {
  /** Null adds a new one. */
  schedule: Schedule | null;
  types: PersonType[];
  onClose: () => void;
};

export function ScheduleForm({ schedule, types, onClose }: ScheduleFormProps) {
  const id = useId();
  const refresh = useRefreshAttendance();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      typeId: schedule?.typeId ?? '',
      startsOn: schedule?.startsOn ?? daysAgo(0),
      weekdays: schedule?.weekdays ?? [1, 2, 3, 4, 5],
      startTime: schedule?.startTime ?? '09:00',
      graceMinutes: schedule?.graceMinutes ?? 15,
    },
  });
  const { errors } = form.formState;
  const save = useFormMutation({
    form,
    mutationFn: (values: Values) => saveSchedule(schedule?.id, values),
    onSuccess: () => {
      toast.success(schedule ? 'Changes saved' : 'Working hours added');
      void refresh();
      onClose();
    },
  });

  return (
    <EditPanel
      title={schedule ? 'Edit working hours' : 'Add working hours'}
      description={
        schedule && schedule.startsOn <= daysAgo(0)
          ? 'These have started already, so changes also apply to past days. To keep those as they are, add new hours instead.'
          : 'They apply from their first day until the next hours of the same person type start.'
      }
      submitLabel={schedule ? 'Save changes' : 'Add working hours'}
      isPending={save.isPending}
      error={save.formError}
      onSubmit={save.submit}
      onClose={onClose}
    >
      <Field data-invalid={!!errors.typeId}>
        <FieldLabel htmlFor={`${id}-type`}>For</FieldLabel>
        <NativeSelect
          id={`${id}-type`}
          className="w-full"
          aria-invalid={!!errors.typeId}
          aria-describedby={errors.typeId ? `${id}-type-error` : undefined}
          {...form.register('typeId')}
        >
          <NativeSelectOption value="">Choose a person type</NativeSelectOption>
          {types.map((type) => (
            <NativeSelectOption key={type.id} value={type.id}>
              {type.pluralName}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <FieldError id={`${id}-type-error`} errors={[errors.typeId]} />
      </Field>
      <TextField label="First day" type="date" error={errors.startsOn} registration={form.register('startsOn')} />
      <Controller
        control={form.control}
        name="weekdays"
        render={({ field }) => (
          <FieldSet className="gap-0">
            <FieldLegend variant="label">Working days</FieldLegend>
            {WEEKDAYS.map((name, index) => (
              <CheckRow
                key={name}
                label={name}
                checked={field.value.includes(index + 1)}
                onChange={(checked) => field.onChange(toggleValue(field.value, index + 1, checked))}
              />
            ))}
            <FieldDescription>Choose none to stop keeping attendance from the first day.</FieldDescription>
          </FieldSet>
        )}
      />
      <TextField label="Starts at" type="time" error={errors.startTime} registration={form.register('startTime')} />
      <TextField
        label="Minutes of grace"
        type="number"
        min={0}
        max={240}
        hint="Whoever arrives after the start and these minutes is late."
        error={errors.graceMinutes}
        registration={form.register('graceMinutes', { valueAsNumber: true })}
      />
    </EditPanel>
  );
}
