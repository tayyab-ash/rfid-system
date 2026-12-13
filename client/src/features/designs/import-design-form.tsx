import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { EditPanel } from '@/components/shared/edit-panel';
import { FileButton } from '@/components/shared/file-button';
import { TextField } from '@/components/shared/text-field';
import { Field, FieldDescription, FieldError, FieldLabel, FieldTitle } from '@/components/ui/field';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { useFormMutation } from '@/lib/api/use-form-mutation';
import { importDesign, useRefreshDesigns, type DesignKind } from './api';
import { DESIGN_FILES } from './design-files';

export function ImportDesignForm({ onClose }: { onClose: () => void }) {
  const refresh = useRefreshDesigns();
  const [file, setFile] = useState<File | null>(null);
  const [isFileMissing, setFileMissing] = useState(false);
  const form = useForm<{ name: string; kind: DesignKind }>({ defaultValues: { name: '', kind: 'CARD' } });
  const save = useFormMutation({
    form,
    mutationFn: ({ name, kind }) => importDesign(name, kind, file!),
    onSuccess: ({ warnings }) => {
      if (warnings.length > 0) toast.warning('Design imported, but some parts were left out. See the notes below it.');
      else toast.success('Design imported');
      void refresh();
      onClose();
    },
  });
  const choose = (chosen: File) => {
    setFile(chosen);
    setFileMissing(false);
    if (!form.getValues('name')) form.setValue('name', chosen.name.replace(/\.\w+$/, ''), { shouldValidate: true });
  };

  return (
    <EditPanel
      title="Import a design"
      description="An HTML file, or a ZIP with one HTML file and its images."
      submitLabel="Import design"
      isPending={save.isPending}
      error={save.formError}
      onSubmit={(event) => {
        event.preventDefault();
        setFileMissing(!file);
        if (file) void save.submit(event);
      }}
      onClose={onClose}
    >
      <Field data-invalid={isFileMissing}>
        <FieldTitle>File</FieldTitle>
        <div className="flex items-center gap-3">
          <FileButton variant="outline" accept={DESIGN_FILES} onFile={choose}>
            Choose file
          </FileButton>
          <span className="min-w-0 truncate text-xs">{file?.name}</span>
        </div>
        {isFileMissing && <FieldError>Choose a file</FieldError>}
      </Field>
      <TextField
        label="Name"
        error={form.formState.errors.name}
        registration={form.register('name', { required: 'Enter a name' })}
      />
      <Field>
        <FieldLabel htmlFor="kind">What is it for?</FieldLabel>
        <NativeSelect id="kind" className="w-full" {...form.register('kind')}>
          <NativeSelectOption value="CARD">Cards</NativeSelectOption>
          <NativeSelectOption value="VOUCHER">Payment vouchers</NativeSelectOption>
        </NativeSelect>
        <FieldDescription>The size comes from the file, or can be set afterwards.</FieldDescription>
      </Field>
    </EditPanel>
  );
}
