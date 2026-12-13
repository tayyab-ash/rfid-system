import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import * as z from 'zod';
import { CheckRow } from '@/components/shared/check-row';
import { EditPanel } from '@/components/shared/edit-panel';
import { TextField } from '@/components/shared/text-field';
import { useFormMutation } from '@/lib/api/use-form-mutation';
import { createDevice, updateDevice, useRefreshDevices, type Device, type DeviceKey, type DeviceValues } from './api';

const schema = z.object({
  name: z.string().trim().min(1, 'Enter a name').max(60, 'Use at most 60 characters'),
  isActive: z.boolean(),
});

type DeviceFormProps = {
  /** Null adds a new one. */
  device: Device | null;
  /** Called with the key of a new device, which can be shown only now. */
  onCreated: (created: DeviceKey) => void;
  onClose: () => void;
};

export function DeviceForm({ device, onCreated, onClose }: DeviceFormProps) {
  const refresh = useRefreshDevices();
  const form = useForm<DeviceValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: device?.name ?? '', isActive: device?.isActive ?? true },
  });
  const save = useFormMutation({
    form,
    mutationFn: async (values: DeviceValues): Promise<DeviceKey | null> => {
      if (!device) return createDevice(values);
      await updateDevice(device.id, values);
      return null;
    },
    onSuccess: (created) => {
      void refresh();
      onClose();
      if (created) onCreated(created);
      else toast.success('Changes saved');
    },
  });

  return (
    <EditPanel
      title={device ? `Edit ${device.name}` : 'Add a device'}
      description="A reader that asks the system by itself whether a card may pass."
      submitLabel={device ? 'Save changes' : 'Add device'}
      isPending={save.isPending}
      error={save.formError}
      onSubmit={save.submit}
      onClose={onClose}
    >
      <TextField
        label="Name"
        placeholder="Main gate"
        hint="Where it is. The scan log shows this name."
        error={form.formState.errors.name}
        registration={form.register('name')}
      />
      <Controller
        control={form.control}
        name="isActive"
        render={({ field }) => (
          <CheckRow
            label="Switched on"
            hint="A device that is switched off cannot check cards."
            checked={field.value}
            onChange={field.onChange}
          />
        )}
      />
    </EditPanel>
  );
}
