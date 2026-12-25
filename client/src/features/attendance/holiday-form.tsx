import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import * as z from 'zod';
import { EditPanel } from '@/components/shared/edit-panel';
import { TextField } from '@/components/shared/text-field';
import { useFormMutation } from '@/lib/api/use-form-mutation';
import { daysAgo } from '@/lib/format';
import { saveHoliday, useRefreshAttendance, type Holiday } from './api';

const schema = z
  .object({
    name: z.string().trim().min(1, 'Enter a name').max(100, 'Use at most 100 characters'),
    startsOn: z.string().min(1, 'Choose a day'),
    endsOn: z.string().min(1, 'Choose a day'),
  })
  .refine(({ startsOn, endsOn }) => endsOn >= startsOn, {
    path: ['endsOn'],
    message: 'Choose the first day or a later one',
  });
type Values = z.infer<typeof schema>;

/** A null holiday adds a new one. */
export function HolidayForm({ holiday, onClose }: { holiday: Holiday | null; onClose: () => void }) {
  const refresh = useRefreshAttendance();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: holiday?.name ?? '',
      startsOn: holiday?.startsOn ?? daysAgo(0),
      endsOn: holiday?.endsOn ?? daysAgo(0),
    },
  });
  const { errors } = form.formState;
  const save = useFormMutation({
    form,
    mutationFn: (values: Values) => saveHoliday(holiday?.id, values),
    onSuccess: () => {
      toast.success(holiday ? 'Changes saved' : 'Holiday added');
      void refresh();
      onClose();
    },
  });

  return (
    <EditPanel
      title={holiday ? `Edit ${holiday.name}` : 'Add a holiday'}
      description="Nobody is absent or late on these days."
      submitLabel={holiday ? 'Save changes' : 'Add holiday'}
      isPending={save.isPending}
      error={save.formError}
      onSubmit={save.submit}
      onClose={onClose}
    >
      <TextField label="Name" placeholder="Eid al-Fitr" error={errors.name} registration={form.register('name')} />
      <TextField label="First day" type="date" error={errors.startsOn} registration={form.register('startsOn')} />
      <TextField
        label="Last day"
        type="date"
        hint="The same as the first for a single day."
        error={errors.endsOn}
        registration={form.register('endsOn')}
      />
    </EditPanel>
  );
}
