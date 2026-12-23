import { useEffect, useState } from 'react';
import { FormAlert } from '@/components/shared/form-alert';
import { Button } from '@/components/ui/button';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';

const CODE_LENGTH = 6;

function useSecondsUntil(iso: string): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return Math.max(0, Math.ceil((new Date(iso).getTime() - now) / 1000));
}

type CodeFormProps = {
  /** Where the code was sent. */
  description: string;
  resendAt: string;
  error: Error | null;
  isVerifying: boolean;
  isResending: boolean;
  /** Calls `onRefused` when the code was wrong. */
  onSubmit: (code: string, onRefused: () => void) => void;
  onResend: () => void;
  backLabel: string;
  onBack: () => void;
};

/** Asks for the emailed code. Used by staff and by cardholders. */
export function CodeForm(props: CodeFormProps) {
  const { isVerifying, onSubmit } = props;
  const [code, setCode] = useState('');
  const wait = useSecondsUntil(props.resendAt);

  const submit = (otp: string) => onSubmit(otp, () => setCode(''));
  const requestCode = () => {
    setCode('');
    props.onResend();
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        submit(code);
      }}
    >
      <h1 className="text-lg font-semibold">Enter your code</h1>
      <p className="text-muted-foreground mt-1 mb-5 text-xs">{props.description}</p>
      <div className="flex flex-col gap-4">
        <FormAlert error={props.error} />
        <InputOTP
          maxLength={CODE_LENGTH}
          value={code}
          onChange={setCode}
          onComplete={submit}
          readOnly={isVerifying} // disabling would drop focus, forcing a click to retry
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
        <Button type="submit" size="lg" className="w-full" disabled={code.length < CODE_LENGTH || isVerifying}>
          {isVerifying ? 'Signing in…' : 'Sign in'}
        </Button>
        <div className="flex justify-between">
          <Button type="button" variant="link" className="px-0" onClick={props.onBack}>
            {props.backLabel}
          </Button>
          <Button
            type="button"
            variant="link"
            className="px-0 tabular-nums"
            disabled={wait > 0 || props.isResending}
            onClick={requestCode}
          >
            {wait > 0 ? `Resend in ${wait}s` : 'Resend code'}
          </Button>
        </div>
      </div>
    </form>
  );
}
