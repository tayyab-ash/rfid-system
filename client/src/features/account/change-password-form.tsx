import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import * as z from 'zod';
import { EditPanel } from '@/components/shared/edit-panel';
import { TextField } from '@/components/shared/text-field';
import { newPasswordFields, passwordsMatch } from '@/features/auth/password-schema';
import { api } from '@/lib/api/client';
import { useFormMutation } from '@/lib/api/use-form-mutation';
import { SESSIONS_KEY } from './api';

const schema = z
  .object({ currentPassword: z.string().min(1, 'Enter your current password'), ...newPasswordFields })
  .refine(passwordsMatch.check, passwordsMatch.error);

export function ChangePasswordForm({ onClose }: { onClose: () => void }) {
  const client = useQueryClient();
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: { currentPassword: '', newPassword: '', repeatPassword: '' },
  });
  const { errors } = form.formState;
  const save = useFormMutation({
    form,
    mutationFn: ({ currentPassword, newPassword }) =>
      api.post('/auth/change-password', { currentPassword, newPassword }),
    onSuccess: () => {
      toast.success('Password changed. Your other devices were signed out.');
      void client.invalidateQueries({ queryKey: SESSIONS_KEY });
      onClose();
    },
  });

  return (
    <EditPanel
      title="Change password"
      description="Your other devices will be signed out."
      submitLabel="Change password"
      isPending={save.isPending}
      error={save.formError}
      onSubmit={save.submit}
      onClose={onClose}
    >
      <TextField
        label="Current password"
        type="password"
        autoComplete="current-password"
        error={errors.currentPassword}
        registration={form.register('currentPassword')}
      />
      <TextField
        label="New password"
        type="password"
        autoComplete="new-password"
        hint="At least 12 characters."
        error={errors.newPassword}
        registration={form.register('newPassword')}
      />
      <TextField
        label="Repeat new password"
        type="password"
        autoComplete="new-password"
        error={errors.repeatPassword}
        registration={form.register('repeatPassword')}
      />
    </EditPanel>
  );
}
