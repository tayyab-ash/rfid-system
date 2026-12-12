import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import * as z from 'zod';
import { FormAlert } from '@/components/shared/form-alert';
import { TextField } from '@/components/shared/text-field';
import { Button, buttonVariants } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { useForgotPassword } from './api';
import { Badge } from './badge';

const schema = z.object({ email: z.email('Enter a valid email address') });

export function ForgotPasswordPage() {
  const request = useForgotPassword();
  const { register, handleSubmit, formState } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { email: '' },
  });
  const backLink = (
    <Link to="/sign-in" className={buttonVariants({ variant: 'link', className: 'w-full' })}>
      Back to sign in
    </Link>
  );

  if (request.isSuccess) {
    return (
      <Badge side="back">
        <h1 className="text-lg font-semibold">Check your email</h1>
        <p className="text-muted-foreground mt-1 mb-5 text-xs">
          If there is an account for that address, a link to choose a new password is on its way. It works for 1 hour.
        </p>
        {backLink}
      </Badge>
    );
  }

  return (
    <Badge side="front">
      <form noValidate onSubmit={handleSubmit((values) => request.mutate(values))}>
        <h1 className="text-lg font-semibold">Reset your password</h1>
        <p className="text-muted-foreground mt-1 mb-5 text-xs">We will email you a link to choose a new one.</p>
        <FieldGroup className="gap-4">
          <FormAlert error={request.error} />
          <TextField
            label="Email"
            type="email"
            autoComplete="email"
            autoFocus
            className="h-9"
            error={formState.errors.email}
            registration={register('email')}
          />
          <Button type="submit" size="lg" className="w-full" disabled={request.isPending}>
            {request.isPending ? 'Sending…' : 'Email me a link'}
          </Button>
          {backLink}
        </FieldGroup>
      </form>
    </Badge>
  );
}
