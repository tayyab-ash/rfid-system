import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import * as z from 'zod';
import { EditPanel } from '@/components/shared/edit-panel';
import { TextField } from '@/components/shared/text-field';
import type { Me } from '@/features/auth/api';
import { useCurrentUser } from '@/features/auth/current-user';
import { api } from '@/lib/api/client';
import { ME_KEY } from '@/lib/api/query-client';
import { useFormMutation } from '@/lib/api/use-form-mutation';

const schema = z.object({
  firstName: z.string().trim().min(1, 'Enter a first name').max(60, 'Use at most 60 characters'),
  lastName: z.string().trim().min(1, 'Enter a last name').max(60, 'Use at most 60 characters'),
  phone: z.string().trim().max(30, 'Use at most 30 characters'),
});

export function EditProfileForm({ onClose }: { onClose: () => void }) {
  const client = useQueryClient();
  const { firstName, lastName, phone } = useCurrentUser();
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: { firstName, lastName, phone: phone ?? '' },
  });
  const { errors } = form.formState;
  const save = useFormMutation({
    form,
    mutationFn: async (values) => (await api.put<Me>('/auth/me', values)).data,
    onSuccess: (me) => {
      // Also renews the name in the sidebar
      client.setQueryData(ME_KEY, me);
      toast.success('Changes saved');
      onClose();
    },
  });

  return (
    <EditPanel
      title="Edit your profile"
      submitLabel="Save changes"
      isPending={save.isPending}
      error={save.formError}
      onSubmit={save.submit}
      onClose={onClose}
    >
      <TextField
        label="First name"
        autoComplete="given-name"
        error={errors.firstName}
        registration={form.register('firstName')}
      />
      <TextField
        label="Last name"
        autoComplete="family-name"
        error={errors.lastName}
        registration={form.register('lastName')}
      />
      <TextField
        label="Phone (optional)"
        type="tel"
        autoComplete="tel"
        error={errors.phone}
        registration={form.register('phone')}
      />
    </EditPanel>
  );
}
