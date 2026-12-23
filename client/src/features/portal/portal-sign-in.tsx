import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import * as z from 'zod';
import { FormAlert } from '@/components/shared/form-alert';
import { TextField } from '@/components/shared/text-field';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { Badge } from '@/features/auth/badge';
import { CodeForm } from '@/features/auth/code-form';
import { useFormMutation } from '@/lib/api/use-form-mutation';
import { sendPortalCode, useSendPortalCode, useVerifyPortalCode, type PortalCodeSent, type PortalSignIn } from './api';

const schema = z.object({
  identifier: z.string().trim().min(1, 'Enter your ID number').max(50, 'Use at most 50 characters'),
  email: z.string().trim().pipe(z.email('Enter a valid email address')),
});

type Sent = PortalCodeSent & { details: PortalSignIn };

export function PortalSignInForm() {
  const [details, setDetails] = useState<PortalSignIn>({ identifier: '', email: '' });
  const [sent, setSent] = useState<Sent | null>(null);
  return (
    <Badge side={sent ? 'back' : 'front'}>
      {sent ? (
        <PortalCode sent={sent} onResent={setSent} onBack={() => setSent(null)} />
      ) : (
        <DetailsForm
          details={details}
          onSent={(next) => {
            setDetails(next.details);
            setSent(next);
          }}
        />
      )}
    </Badge>
  );
}

function DetailsForm({ details, onSent }: { details: PortalSignIn; onSent: (sent: Sent) => void }) {
  const form = useForm<PortalSignIn>({
    resolver: zodResolver(schema),
    defaultValues: details,
  });
  const { register } = form;
  const { errors } = form.formState;
  const send = useFormMutation({
    form,
    mutationFn: async (values: PortalSignIn) => ({ ...(await sendPortalCode(values)), details: values }),
    onSuccess: onSent,
  });
  return (
    <form noValidate onSubmit={send.submit}>
      <h1 className="text-lg font-semibold">Your card</h1>
      <p className="text-muted-foreground mt-1 mb-5 text-xs">
        See your card, report it lost, request a new one or send a new photo.
      </p>
      <FieldGroup className="gap-4">
        <FormAlert error={send.formError} />
        <TextField
          label="ID number"
          hint="As on your card, such as your CMS number or employee ID."
          autoComplete="username"
          autoCapitalize="characters"
          autoFocus
          className="h-9"
          error={errors.identifier}
          registration={register('identifier')}
        />
        <TextField
          label="Email"
          hint="The one the card office has for you."
          type="email"
          autoComplete="email"
          className="h-9"
          error={errors.email}
          registration={register('email')}
        />
        <Button type="submit" size="lg" className="mt-1 w-full" disabled={send.isPending}>
          {send.isPending ? 'Sending…' : 'Email me a code'}
        </Button>
      </FieldGroup>
    </form>
  );
}

type PortalCodeProps = { sent: Sent; onResent: (sent: Sent) => void; onBack: () => void };

function PortalCode({ sent, onResent, onBack }: PortalCodeProps) {
  const { details } = sent;
  const verify = useVerifyPortalCode();
  const resend = useSendPortalCode();
  return (
    <CodeForm
      description={`We emailed a 6-digit code to ${details.email}.`}
      resendAt={sent.resendAt}
      error={verify.error ?? resend.error}
      isVerifying={verify.isPending}
      isResending={resend.isPending}
      // On success the cardholder is loaded and PortalPage moves on
      onSubmit={(code, onRefused) => {
        resend.reset();
        verify.mutate(code, { onError: onRefused });
      }}
      onResend={() => {
        verify.reset();
        resend.mutate(details, { onSuccess: (answer) => onResent({ ...answer, details }) });
      }}
      backLabel="Change details"
      onBack={onBack}
    />
  );
}
