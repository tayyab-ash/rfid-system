import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import * as z from 'zod';
import { CheckRow } from '@/components/shared/check-row';
import { EditPanel } from '@/components/shared/edit-panel';
import { TextField } from '@/components/shared/text-field';
import { useFormMutation } from '@/lib/api/use-form-mutation';
import { saveLookup, useRefreshLookups, type LookupItem } from './api';
import type { LookupConfig } from './config';
import { LookupSelect } from './lookup-select';

const createSchema = ({ hasCode, hasLevelAndDepartment }: LookupConfig) =>
  z.object({
    name: z.string().trim().min(1, 'Enter a name').max(200, 'Use at most 200 characters'),
    isActive: z.boolean(),
    code: hasCode
      ? z
          .string()
          .trim()
          .regex(/^[a-z0-9][a-z0-9-]{0,19}$/i, 'Use up to 20 letters, numbers and hyphens')
      : z.string(),
    levelId: hasLevelAndDepartment ? z.string().min(1, 'Choose a level') : z.string(),
    departmentId: hasLevelAndDepartment ? z.string().min(1, 'Choose a department') : z.string(),
  });
type Values = z.infer<ReturnType<typeof createSchema>>;

type LookupFormProps = {
  config: LookupConfig;
  item: LookupItem | null;
  /** For a new program: the department it is added to. */
  department?: { id: string; name: string };
  onClose: () => void;
};

export function LookupForm({ config, item, department: newInDepartment, onClose }: LookupFormProps) {
  const { singular, hasCode, hasLevelAndDepartment } = config;
  const refresh = useRefreshLookups();
  const form = useForm<Values>({
    resolver: zodResolver(createSchema(config)),
    defaultValues: {
      name: item?.name ?? '',
      code: item?.code ?? '',
      levelId: item?.levelId ?? '',
      departmentId: item?.departmentId ?? newInDepartment?.id ?? '',
      isActive: item?.isActive ?? true,
    },
  });
  const { errors } = form.formState;
  const save = useFormMutation({
    form,
    // The API refuses fields that an entry of this kind does not have
    mutationFn: ({ name, isActive, code, levelId, departmentId }: Values) =>
      saveLookup(config.path, item?.id, {
        name,
        isActive,
        ...(hasCode && { code }),
        ...(hasLevelAndDepartment && { levelId, departmentId }),
      }),
    onSuccess: () => {
      toast.success(item ? 'Changes saved' : `Added the ${singular}`);
      void refresh();
      onClose();
    },
  });

  return (
    <EditPanel
      title={item ? `Edit ${item.name}` : `Add a ${singular}`}
      submitLabel={item ? 'Save changes' : `Add ${singular}`}
      isPending={save.isPending}
      error={save.formError}
      onSubmit={save.submit}
      onClose={onClose}
    >
      <TextField
        label="Name"
        placeholder={config.namePlaceholder}
        error={errors.name}
        registration={form.register('name')}
      />
      {hasCode && (
        <TextField
          label="Code"
          className="uppercase"
          hint="A short, unique code used in imports."
          error={errors.code}
          registration={form.register('code')}
        />
      )}
      {hasLevelAndDepartment && (
        <>
          <LookupSelect
            path="departments"
            label="Department"
            emptyLabel="Choose a department"
            current={item?.departmentId ? { id: item.departmentId, name: item.departmentName ?? '' } : newInDepartment}
            error={errors.departmentId}
            registration={form.register('departmentId')}
          />
          <LookupSelect
            path="program-levels"
            label="Level"
            emptyLabel="Choose a level"
            current={item?.levelId ? { id: item.levelId, name: item.levelName ?? '' } : undefined}
            error={errors.levelId}
            registration={form.register('levelId')}
          />
        </>
      )}
      <Controller
        control={form.control}
        name="isActive"
        render={({ field }) => (
          <CheckRow
            label="Active"
            hint="Inactive entries stay on existing records but cannot be chosen for new ones."
            checked={field.value}
            onChange={field.onChange}
          />
        )}
      />
    </EditPanel>
  );
}
