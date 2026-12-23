import { useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { FullPageSpinner } from '@/components/shared/states';
import { useMe, useResendCode, useVerifyCode, type OtpSent } from './api';
import { Badge } from './badge';
import { CodeForm } from './code-form';
import { PasswordForm } from './password-form';

/** Only paths inside this app, so a crafted link cannot redirect elsewhere. */
function safePath(next: string | null): string {
  return next && /^\/(?![/\\])/.test(next) ? next : '/';
}

export function SignInPage() {
  const [params] = useSearchParams();
  const [sent, setSent] = useState<OtpSent | null>(null);
  const me = useMe();

  if (me.isPending) return <FullPageSpinner />;
  if (me.data) return <Navigate to={safePath(params.get('next'))} replace />;

  return (
    <Badge side={sent ? 'back' : 'front'}>
      {sent ? (
        <StaffCode sent={sent} onResent={setSent} onBack={() => setSent(null)} />
      ) : (
        <PasswordForm onSent={setSent} />
      )}
    </Badge>
  );
}

type StaffCodeProps = { sent: OtpSent; onResent: (sent: OtpSent) => void; onBack: () => void };

function StaffCode({ sent, onResent, onBack }: StaffCodeProps) {
  const verify = useVerifyCode();
  const resend = useResendCode();
  return (
    <CodeForm
      description={`We emailed a 6-digit code to ${sent.destination}.`}
      resendAt={sent.resendAt}
      error={verify.error ?? resend.error}
      isVerifying={verify.isPending}
      isResending={resend.isPending}
      // On success the signed-in user is loaded and SignInPage moves on
      onSubmit={(code, onRefused) => {
        resend.reset();
        verify.mutate(code, { onError: onRefused });
      }}
      onResend={() => {
        verify.reset();
        resend.mutate(undefined, { onSuccess: onResent });
      }}
      backLabel="Use another account"
      onBack={onBack}
    />
  );
}
