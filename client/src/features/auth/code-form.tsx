import { useEffect, useState } from 'react';
import { FormAlert } from '@/components/shared/form-alert';
import { Button } from '@/components/ui/button';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';
import { useResendCode, useVerifyCode, type OtpSent } from './api';

const CODE_LENGTH = 6;

function useSecondsUntil(iso: string): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return Math.max(0, Math.ceil((new Date(iso).getTime() - now) / 1000));
}

type CodeFormProps = { sent: OtpSent; onResent: (sent: OtpSent) => void; onBack: () => void };

export function CodeForm({ sent, onResent, onBack }: CodeFormProps) {
  const [code, setCode] = useState('');
  const verify = useVerifyCode();
  const resend = useResendCode();
  const wait = useSecondsUntil(sent.resendAt);

  // On success the signed-in user is loaded and SignInPage moves on
  const submit = (otp: string) => {
    resend.reset();
    verify.mutate(otp, { onError: () => setCode('') });
  };
  const requestCode = () => {
    verify.reset();
    setCode('');
    resend.mutate(undefined, { onSuccess: onResent });
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        submit(code);
      }}
    >
      <h1 className="text-lg font-semibold">Enter your code</h1>
      <p className="text-muted-foreground mt-1 mb-5 text-xs">We emailed a 6-digit code to {sent.destination}.</p>
      <div className="flex flex-col gap-4">
        <FormAlert error={verify.error ?? resend.error} />
        <InputOTP
          maxLength={CODE_LENGTH}
          value={code}
          onChange={setCode}
          onComplete={submit}
          readOnly={verify.isPending} // disabling would drop focus, forcing a click to retry
          autoFocus
          autoComplete="one-time-code"
          aria-label="6-digit code"
        >
          <InputOTPGroup className="w-full">
            {Array.from({ length: CODE_LENGTH }, (_, index) => (
              <InputOTPSlot key={index} index={index} className="h-11 flex-1 text-lg font-medium tabular-nums" />
            ))}
          </InputOTPGroup>
        </InputOTP>
        <Button type="submit" size="lg" className="w-full" disabled={code.length < CODE_LENGTH || verify.isPending}>
          {verify.isPending ? 'Signing in…' : 'Sign in'}
        </Button>
        <div className="flex justify-between">
          <Button type="button" variant="link" className="px-0" onClick={onBack}>
            Use another account
          </Button>
          <Button
            type="button"
            variant="link"
            className="px-0 tabular-nums"
            disabled={wait > 0 || resend.isPending}
            onClick={requestCode}
          >
            {wait > 0 ? `Resend in ${wait}s` : 'Resend code'}
          </Button>
        </div>
      </div>
    </form>
  );
}
