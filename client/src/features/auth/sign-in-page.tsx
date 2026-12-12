import { useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { FullPageSpinner } from '@/components/shared/states';
import { useMe, type OtpSent } from './api';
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
        <CodeForm sent={sent} onResent={setSent} onBack={() => setSent(null)} />
      ) : (
        <PasswordForm onSent={setSent} />
      )}
    </Badge>
  );
}
