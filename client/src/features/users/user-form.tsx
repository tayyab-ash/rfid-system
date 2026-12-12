import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import * as z from 'zod';
import { CheckRow } from '@/components/shared/check-row';
import { EditPanel } from '@/components/shared/edit-panel';
import { TextField } from '@/components/shared/text-field';
import { toggleValue } from '@/components/shared/toggle-value';
import { FieldDescription, FieldError, FieldLegend, FieldSet } from '@/components/ui/field';
import { useCurrentUser } from '@/features/auth/current-user';
import { useFormMutation } from '@/lib/api/use-form-mutation';
import { inviteUser, updateUser, useAssignableRoles, useRefreshUsers, type User } from './api';

const schema = z.object({
  firstName: z.string().trim().min(1, 'Enter a first name').max(60),
  lastName: z.string().trim().min(1, 'Enter a last name').max(60),
  email: z.email('Enter a valid email address'),
  phone: z.string().trim().max(30, 'Use at most 30 characters'),
  roleIds: z.array(z.string()),
});
type Values = z.infer<typeof schema>;

/** Invites a new person, or edits the given one. */
export function UserForm({ user, onClose }: { user: User | null; onClose: () => void }) {
  const isSelf = useCurrentUser().id === user?.id;
  const roles = useAssignableRoles();
  const refresh = useRefreshUsers();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      firstName: user?.firstName ?? '',
      lastName: user?.lastName ?? '',
      email: user?.email ?? '',
      phone: user?.phone ?? '',
      roleIds: user?.roles.map((role) => role.id) ?? [],
    },
  });
  const { errors } = form.formState;
  const save = useFormMutation({
    form,
    mutationFn: async (values: Values) =>
      user ? { user: await updateUser(user.id, values), emailSent: true } : inviteUser(values),
    onSuccess: ({ user: saved, emailSent }) => {
      if (user) toast.success('Changes saved');
      else if (emailSent) toast.success(`Invite sent to ${saved.email}`);
      else toast.warning('The account was created, but the email could not be sent. Use "Resend invite" to try again.');
      void refresh();
      onClose();
    },
  });

  return (
    <EditPanel
      title={user ? `Edit ${user.firstName} ${user.lastName}` : 'Invite a user'}
      description={user ? undefined : 'They get an email with a link to choose a password.'}
      submitLabel={user ? 'Save changes' : 'Send invite'}
      isPending={save.isPending}
      error={save.formError}
      onSubmit={save.submit}
      onClose={onClose}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="First name" error={errors.firstName} registration={form.register('firstName')} />
        <TextField label="Last name" error={errors.lastName} registration={form.register('lastName')} />
      </div>
      <TextField label="Email" type="email" error={errors.email} registration={form.register('email')} />
      <TextField label="Phone (optional)" type="tel" error={errors.phone} registration={form.register('phone')} />
      <Controller
        control={form.control}
        name="roleIds"
        render={({ field, fieldState }) => (
          <FieldSet className="gap-1">
            <FieldLegend variant="label">Roles</FieldLegend>
            <FieldDescription>
              {isSelf ? 'You cannot change your own roles.' : 'What this person can see and do.'}
            </FieldDescription>
            {roles.data?.map((role) => (
              <CheckRow
                key={role.id}
                label={role.name}
                disabled={isSelf}
                checked={field.value.includes(role.id)}
                onChange={(checked) => field.onChange(toggleValue(field.value, role.id, checked))}
              />
            ))}
            <FieldError errors={[fieldState.error]} />
          </FieldSet>
        )}
      />
    </EditPanel>
  );
}
