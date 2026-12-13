import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { EditPanel } from '@/components/shared/edit-panel';
import { TextField } from '@/components/shared/text-field';
import { useFormMutation } from '@/lib/api/use-form-mutation';
import { updateDesign, useRefreshDesigns, type Design } from './api';

const number = { required: 'Enter a number', valueAsNumber: true };

export function DesignSettingsForm({ design, onClose }: { design: Design; onClose: () => void }) {
  const refresh = useRefreshDesigns();
  const { name, widthMm, heightMm, canvasWidth } = design;
  const form = useForm({ defaultValues: { name, widthMm, heightMm, canvasWidth } });
  const { errors } = form.formState;
  const save = useFormMutation({
    form,
    mutationFn: (values) => updateDesign(design.id, values),
    onSuccess: () => {
      toast.success('Changes saved');
      void refresh();
      onClose();
    },
  });
  return (
    <EditPanel
      title={`Edit ${design.name}`}
      submitLabel="Save changes"
      isPending={save.isPending}
      error={save.formError}
      onSubmit={save.submit}
      onClose={onClose}
    >
      <TextField label="Name" error={errors.name} registration={form.register('name', { required: 'Enter a name' })} />
      <div className="grid grid-cols-2 gap-4">
        <TextField
          label="Page width (mm)"
          type="number"
          step="any"
          error={errors.widthMm}
          registration={form.register('widthMm', number)}
        />
        <TextField
          label="Page height (mm)"
          type="number"
          step="any"
          error={errors.heightMm}
          registration={form.register('heightMm', number)}
        />
      </div>
      <TextField
        label="Design width (pixels)"
        type="number"
        hint="How wide the HTML was drawn. It is scaled to fit the page: a smaller number makes everything larger."
        error={errors.canvasWidth}
        registration={form.register('canvasWidth', number)}
      />
    </EditPanel>
  );
}
