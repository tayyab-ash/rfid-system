import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import * as z from 'zod';
import { CheckRow } from '@/components/shared/check-row';
import { EditPanel } from '@/components/shared/edit-panel';
import { TextField } from '@/components/shared/text-field';
import { toggleValue } from '@/components/shared/toggle-value';
import { Checkbox } from '@/components/ui/checkbox';
import { FieldLegend, FieldSet } from '@/components/ui/field';
import { useHolds, type Grant } from '@/features/auth/current-user';
import { useFormMutation } from '@/lib/api/use-form-mutation';
import { saveRole, useRefreshRoles, type Role, type RoleList } from './api';

const schema = z.object({
  name: z.string().trim().min(1, 'Enter a name').max(60, 'Use at most 60 characters'),
  description: z.string().trim().max(300, 'Use at most 300 characters'),
  permissions: z.array(z.string()),
});
type Values = z.infer<typeof schema>;

type RoleFormProps = { role: Role | null; list: RoleList; onClose: () => void };

export function RoleForm({ role, list, onClose }: RoleFormProps) {
  const holds = useHolds();
  const refresh = useRefreshRoles();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: role?.name ?? '',
      description: role?.description ?? '',
      permissions: role?.permissions ?? [],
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
            {list.groups.map((group) => (
              <FieldSet key={group.title} className="gap-1">
                <FieldLegend variant="label">{group.title}</FieldLegend>
                {group.byPersonType ? (
                  <TypePermissions
                    permissions={group.permissions}
                    personTypes={list.personTypes}
                    value={field.value}
                    onChange={field.onChange}
                  />
                ) : (
                  group.permissions.map(({ key, label }) => (
                    <CheckRow
                      key={key}
                      label={label}
                      hint={holds(key) ? undefined : 'You can only change permissions that you have yourself.'}
                      disabled={!holds(key)}
                      checked={field.value.includes(key)}
                      onChange={(checked) => field.onChange(toggleValue(field.value, key, checked))}
                    />
                  ))
                )}
              </FieldSet>
            ))}
          </>
        )}
      />
    </EditPanel>
  );
}

type TypePermissionsProps = {
  permissions: RoleList['groups'][number]['permissions'];
  personTypes: RoleList['personTypes'];
  value: Grant[];
  onChange: (value: Grant[]) => void;
};

/** A small grid: each permission can be given for everyone, or for some person types. */
function TypePermissions({ permissions, personTypes, value, onChange }: TypePermissionsProps) {
  const holds = useHolds();
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead>
          <tr className="text-muted-foreground">
            <td />
            {['Everyone', ...personTypes.map(({ pluralName }) => pluralName)].map((title) => (
              <th key={title} scope="col" className="px-2 py-1 font-normal">
                {title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {permissions.map(({ key, label }) => {
            const isForEveryone = value.includes(key);
            // "Everyone" replaces the single choices, so the two never overlap
            const setEveryone = (checked: boolean) =>
              onChange(
                toggleValue(checked ? value.filter((grant) => !grant.startsWith(`${key}:`)) : value, key, checked),
              );
            return (
              <tr key={key}>
                <th scope="row" className="py-1.5 pe-2 text-start font-normal">
                  {label}
                </th>
                <td className="px-2">
                  <Checkbox
                    className="mx-auto"
                    aria-label={`${label}: everyone`}
                    checked={isForEveryone}
                    disabled={!holds(key)}
                    onCheckedChange={setEveryone}
                  />
                </td>
                {personTypes.map(({ id, pluralName }) => {
                  const grant = `${key}:${id}`;
                  return (
                    <td key={id} className="px-2">
                      <Checkbox
                        className="mx-auto"
                        aria-label={`${label}: ${pluralName}`}
                        checked={isForEveryone || value.includes(grant)}
                        disabled={isForEveryone || !holds(grant)}
                        onCheckedChange={(checked) => onChange(toggleValue(value, grant, checked))}
                      />
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
