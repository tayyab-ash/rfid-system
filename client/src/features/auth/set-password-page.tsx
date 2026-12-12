import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import * as z from 'zod';
import { FormAlert } from '@/components/shared/form-alert';
import { TextField } from '@/components/shared/text-field';
import { Button, buttonVariants } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { api } from '@/lib/api/client';
import { useFormMutation } from '@/lib/api/use-form-mutation';
import { Badge } from './badge';
import { newPasswordFields, passwordsMatch } from './password-schema';

const schema = z.object(newPasswordFields).refine(passwordsMatch.check, passwordsMatch.error);

/** Where invite and reset emails lead. The token is in the part after "#". */
export function SetPasswordPage() {
  const { hash } = useLocation();
  const [token] = useState(() => hash.slice(1));
  const navigate = useNavigate();
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: { newPassword: '', repeatPassword: '' },
  });
  const { errors } = form.formState;
  const save = useFormMutation({
    form,
    mutationFn: ({ newPassword }) => api.post('/auth/set-password', { token, password: newPassword }),
    onSuccess: () => {
      toast.success('Password saved. You can sign in now.');
      return navigate('/sign-in', { replace: true });
    },
  });

  return (
    <Badge side="front">
      <form noValidate onSubmit={save.submit}>
        <h1 className="text-lg font-semibold">Choose a password</h1>
        <p className="text-muted-foreground mt-1 mb-5 text-xs">Several words together are easy to remember and safe.</p>
        <FieldGroup className="gap-4">
          <FormAlert error={save.formError} />
          <TextField
            label="New password"
            type="password"
            autoComplete="new-password"
            autoFocus
            className="h-9"
            hint="At least 12 characters."
            error={errors.newPassword}
            registration={form.register('newPassword')}
          />
          <TextField
            label="Repeat password"
            type="password"
            autoComplete="new-password"
            className="h-9"
            error={errors.repeatPassword}
            registration={form.register('repeatPassword')}
          />
          <Button type="submit" size="lg" className="w-full" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : 'Save password'}
          </Button>
          {save.formError && (
            <Link to="/forgot-password" className={buttonVariants({ variant: 'link', className: 'w-full' })}>
              Ask for a new link
            </Link>
          )}
        </FieldGroup>
      </form>
    </Badge>
  );
}
