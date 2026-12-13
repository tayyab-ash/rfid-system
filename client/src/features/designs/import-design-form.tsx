import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { EditPanel } from '@/components/shared/edit-panel';
import { FileButton } from '@/components/shared/file-button';
import { TextField } from '@/components/shared/text-field';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldLabel, FieldTitle } from '@/components/ui/field';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { useFormMutation } from '@/lib/api/use-form-mutation';
import { importDesign, useRefreshDesigns, type DesignKind } from './api';
import { DESIGN_FILES, EXAMPLE_HTML, toHtmlFile } from './design-files';
import { HtmlField } from './html-field';

const SOURCES = [
  { value: 'file', label: 'Upload a file' },
  { value: 'html', label: 'Write HTML' },
] as const;

export function ImportDesignForm({ onClose }: { onClose: () => void }) {
  const refresh = useRefreshDesigns();
  const [source, setSource] = useState<'file' | 'html'>('file');
  const [file, setFile] = useState<File | null>(null);
  const [html, setHtml] = useState('');
  const [isMissing, setMissing] = useState(false);
  const design = source === 'file' ? file : html.trim() ? toHtmlFile(html) : null;
  const form = useForm<{ name: string; kind: DesignKind }>({ defaultValues: { name: '', kind: 'CARD' } });
  const save = useFormMutation({
    form,
    mutationFn: ({ name, kind }) => importDesign(name, kind, design!),
    onSuccess: ({ warnings }) => {
      if (warnings.length > 0) toast.warning('Design imported, but some parts were left out. See the notes below it.');
      else toast.success('Design imported');
      void refresh();
      onClose();
    },
  });
  const choose = (chosen: File) => {
    setFile(chosen);
    setMissing(false);
    if (!form.getValues('name')) form.setValue('name', chosen.name.replace(/\.\w+$/, ''), { shouldValidate: true });
  };

  return (
    <EditPanel
      title="Import a design"
      description="Upload a file, or write the HTML here."
      isWide={source === 'html'}
      submitLabel="Import design"
      isPending={save.isPending}
      error={save.formError}
      onSubmit={(event) => {
        event.preventDefault();
        setMissing(!design);
        if (design) void save.submit(event);
      }}
      onClose={onClose}
    >
      <div role="group" aria-label="Where the design comes from" className="flex gap-2">
        {SOURCES.map(({ value, label }) => (
          <Button
            key={value}
            type="button"
            size="sm"
            variant={source === value ? 'secondary' : 'ghost'}
            aria-pressed={source === value}
            onClick={() => {
              setSource(value);
              setMissing(false);
            }}
          >
            {label}
          </Button>
        ))}
      </div>
      {source === 'file' ? (
        <Field data-invalid={isMissing}>
          <FieldTitle>File</FieldTitle>
          <div className="flex items-center gap-3">
            <FileButton variant="outline" accept={DESIGN_FILES} onFile={choose}>
              Choose file
            </FileButton>
            <span className="min-w-0 truncate text-xs">{file?.name}</span>
          </div>
          {isMissing ? (
            <FieldError>Choose a file</FieldError>
          ) : (
            <FieldDescription>An HTML file, or a ZIP with one HTML file and its images.</FieldDescription>
          )}
        </Field>
      ) : (
        <HtmlField
          value={html}
          onChange={(value) => {
            setHtml(value);
            setMissing(false);
          }}
          isMissing={isMissing}
          hint="Styles go in a <style> element. To use your own images, upload a ZIP instead. The placeholders are listed on the page behind this panel."
          action={
            !html && (
              <Button type="button" variant="ghost" size="sm" className="w-auto" onClick={() => setHtml(EXAMPLE_HTML)}>
                Start from an example
              </Button>
            )
          }
        />
      )}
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
        <FieldDescription>The size comes from the design, or can be set afterwards.</FieldDescription>
      </Field>
    </EditPanel>
  );
}
