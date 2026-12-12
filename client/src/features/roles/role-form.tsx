import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import * as z from 'zod';
import { CheckRow } from '@/components/shared/check-row';
import { EditPanel } from '@/components/shared/edit-panel';
import { TextField } from '@/components/shared/text-field';
import { toggleValue } from '@/components/shared/toggle-value';
import { FieldLegend, FieldSet } from '@/components/ui/field';
import { useCan, type Permission } from '@/features/auth/current-user';
import { useFormMutation } from '@/lib/api/use-form-mutation';
import { saveRole, useRefreshRoles, type Role, type RoleList } from './api';

const schema = z.object({
  name: z.string().trim().min(1, 'Enter a name').max(60, 'Use at most 60 characters'),
  description: z.string().trim().max(300, 'Use at most 300 characters'),
  permissions: z.array(z.custom<Permission>()),
});
type Values = z.infer<typeof schema>;

type RoleFormProps = { role: Role | null; groups: RoleList['groups']; onClose: () => void };

export function RoleForm({ role, groups, onClose }: RoleFormProps) {
  const can = useCan();
  const refresh = useRefreshRoles();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: role?.name ?? '',
      description: role?.description ?? '',
      permissions: (role?.permissions ?? []) as Permission[],
    },
  });
  const { errors } = form.formState;
  const save = useFormMutation({
    form,
    mutationFn: (values: Values) => saveRole(role?.id, values),
    onSuccess: () => {
      toast.success(role ? 'Changes saved' : 'Role created');
      void refresh();
      onClose();
    },
  });

  return (
    <EditPanel
      title={role ? `Edit ${role.name}` : 'New role'}
      description={
        role && role.userCount > 0
          ? `Changes apply at once to ${role.userCount} ${role.userCount === 1 ? 'person' : 'people'}.`
          : undefined
      }
      submitLabel={role ? 'Save changes' : 'Create role'}
      isPending={save.isPending}
      error={save.formError}
      onSubmit={save.submit}
      onClose={onClose}
    >
      <TextField label="Name" error={errors.name} registration={form.register('name')} />
      <TextField
        label="Description (optional)"
        error={errors.description}
        registration={form.register('description')}
      />
      <Controller
        control={form.control}
        name="permissions"
        render={({ field }) => (
          <>
            {groups.map((group) => (
              <FieldSet key={group.title} className="gap-1">
                <FieldLegend variant="label">{group.title}</FieldLegend>
                {group.permissions.map((permission) => {
                  const key = permission.key as Permission;
                  return (
                    <CheckRow
                      key={key}
                      label={permission.label}
                      hint={can(key) ? undefined : 'You can only change permissions that you have yourself.'}
                      disabled={!can(key)}
                      checked={field.value.includes(key)}
                      onChange={(checked) => field.onChange(toggleValue(field.value, key, checked))}
                    />
                  );
                })}
              </FieldSet>
            ))}
          </>
        )}
      />
    </EditPanel>
  );
}
