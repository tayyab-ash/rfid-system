import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import * as z from 'zod';
import { FileButton } from '@/components/shared/file-button';
import { FormAlert } from '@/components/shared/form-alert';
import { PageHeader } from '@/components/shared/page-header';
import { ErrorState } from '@/components/shared/states';
import { TextField } from '@/components/shared/text-field';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldGroup, FieldTitle } from '@/components/ui/field';
import { Skeleton } from '@/components/ui/skeleton';
import { IMAGE_TYPES } from '@/lib/image-types';
import { useFormMutation } from '@/lib/api/use-form-mutation';
import { saveBranding, useApplyBranding, useBranding, useChangeLogo, type Branding } from './api';
import { BrandLogo } from './brand';

const schema = z.object({
  name: z.string().trim().min(1, 'Enter a name').max(80, 'Use at most 80 characters'),
  color: z.string().regex(/^#[0-9a-f]{6}$/i, 'Use a color code like #0d6b84'),
});

export function BrandingPage() {
  const branding = useBranding();
  return (
    <>
      <PageHeader title="Branding" description="Shown on the sign-in page, in the sidebar and in emails." />
      {branding.data && <BrandingForm branding={branding.data} />}
      {branding.isPending && <Skeleton className="h-64 max-w-2xl" />}
      {branding.isLoadingError && <ErrorState error={branding.error} onRetry={() => void branding.refetch()} />}
    </>
  );
}

function BrandingForm({ branding }: { branding: Branding }) {
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: { name: branding.name, color: branding.color },
  });
  const { errors, isDirty } = form.formState;
  const color = useWatch({ control: form.control, name: 'color' });
  const apply = useApplyBranding();
  const save = useFormMutation({
    form,
    mutationFn: saveBranding,
    onSuccess: (saved) => {
      apply(saved);
      form.reset({ name: saved.name, color: saved.color });
      toast.success('Branding saved');
    },
  });
  const isValidColor = schema.shape.color.safeParse(color).success;

  return (
    <div className="bg-card max-w-2xl divide-y rounded-lg border">
      <LogoField hasLogo={!!branding.logoVersion} />
      <form noValidate onSubmit={save.submit} className="p-4">
        <FieldGroup className="gap-4">
          <FormAlert error={save.formError} />
          <TextField label="Organization name" error={errors.name} registration={form.register('name')} />
          <div className="flex items-start gap-3">
            <div className="flex-1">
              <TextField
                label="Main color"
                hint="Adjusted slightly in light and dark mode to keep text readable."
                error={errors.color}
                registration={form.register('color')}
              />
            </div>
            <input
              type="color"
              aria-label="Pick a color"
              className="mt-6 h-8 w-12 cursor-pointer rounded-md border bg-transparent p-1"
              value={isValidColor ? color : branding.color}
              onChange={(event) =>
                form.setValue('color', event.target.value, { shouldDirty: true, shouldValidate: true })
              }
            />
          </div>
          <div>
            <Button type="submit" disabled={!isDirty || save.isPending}>
              {save.isPending ? 'Saving…' : 'Save branding'}
            </Button>
          </div>
        </FieldGroup>
      </form>
    </div>
  );
}

function LogoField({ hasLogo }: { hasLogo: boolean }) {
  const change = useChangeLogo();
  return (
    <div className="flex flex-wrap items-center gap-4 p-4">
      <div className="grid size-16 place-items-center rounded-lg border bg-white p-1.5">
        <BrandLogo className="size-full" />
      </div>
      <Field className="w-auto flex-1">
        <FieldTitle>Logo</FieldTitle>
        <FieldDescription>JPG, PNG or WebP, up to 2 MB. Square images fit best.</FieldDescription>
      </Field>
      <div className="flex gap-2">
        <FileButton
          variant="outline"
          accept={IMAGE_TYPES}
          disabled={change.isPending}
          onFile={(file) => change.mutate(file)}
        >
          {hasLogo ? 'Replace logo' : 'Upload logo'}
        </FileButton>
        {hasLogo && (
          <Button variant="ghost" disabled={change.isPending} onClick={() => change.mutate(null)}>
            Remove
          </Button>
        )}
      </div>
    </div>
  );
}
