import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import * as z from 'zod';
import { CheckRow } from '@/components/shared/check-row';
import { EditPanel } from '@/components/shared/edit-panel';
import { TextField } from '@/components/shared/text-field';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { useFormMutation } from '@/lib/api/use-form-mutation';
import { createDevice, updateDevice, useRefreshDevices, type Device, type DeviceKey, type DeviceValues } from './api';
import { GATE_MODES, MODE_KEYS } from './gate-modes';

const schema = z.object({
  name: z.string().trim().min(1, 'Enter a name').max(60, 'Use at most 60 characters'),
  isActive: z.boolean(),
  mode: z.enum(['CHECK', 'ENTRY', 'EXIT', 'BOTH']),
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
    defaultValues: { name: device?.name ?? '', isActive: device?.isActive ?? true, mode: device?.mode ?? 'CHECK' },
  });
  const mode = useWatch({ control: form.control, name: 'mode' });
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
      <Field>
        <FieldLabel htmlFor="device-mode">Used for</FieldLabel>
        <NativeSelect
          id="device-mode"
          className="w-full"
          aria-describedby="device-mode-hint"
          {...form.register('mode')}
        >
          {MODE_KEYS.map((key) => (
            <NativeSelectOption key={key} value={key}>
              {GATE_MODES[key].label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <FieldDescription id="device-mode-hint">{GATE_MODES[mode].hint}</FieldDescription>
      </Field>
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
