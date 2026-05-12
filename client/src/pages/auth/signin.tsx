import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import LockIcon from '@/assets/rfid-logo.svg';
import { cn } from '@/lib/utils';
import * as z from 'zod';
import { useForm, type SubmitHandler } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

const User = z.object({
  email: z.email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters long'),
});

function Signin() {
  const [showPassword, setShowPassword] = useState(false);
  const form = useForm<z.infer<typeof User>>({
    resolver: zodResolver(User),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const onSubmit: SubmitHandler<z.infer<typeof User>> = (data) => {
    console.log(data);
  };

  return (
    <div
      className={cn(
        'h-screen w-full',
        'absolute inset-0',
        'bg-size-[20px_20px]',
        'bg-[radial-gradient(#d4d4d4_1px,transparent_1px)]',
        'dark:bg-[radial-gradient(#404040_1px,transparent_1px)]',
      )}
    >
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-white mask-[radial-gradient(ellipse_at_center,transparent_20%,black)] dark:bg-black"></div>
      <div className="relative z-10 flex h-full items-center justify-center">
        <Card className="w-full max-w-[360px] shadow-md">
          <CardHeader>
            <div className="flex w-full justify-center py-3">
              <div className="flex items-center">
                <img src={LockIcon} alt="RFID Logo" className="h-10 w-10" />
                <h2 className="text-[16px] font-semibold">RFID System</h2>
              </div>
            </div>
            <CardTitle className="text-left">Login to your account</CardTitle>
            <CardDescription className="text-left">Enter your email below to login to your account</CardDescription>
          </CardHeader>
          <CardContent>
            <form noValidate onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4">
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="email">Email Address</FieldLabel>
                  <Input
                    id="email"
                    type="email"
                    placeholder="user@example.com"
                    autoComplete="email"
                    aria-invalid={!!form.formState.errors.email}
                    {...form.register('email')}
                  />
                  {form.formState.errors.email && <FieldError errors={[form.formState.errors.email]} />}
                </Field>
                <Field>
                  <div className="flex items-center">
                    <FieldLabel htmlFor="password">Password</FieldLabel>
                    <a
                      href="/"
                      className="text-muted-foreground ml-auto inline-block text-xs underline-offset-4 hover:underline"
                    >
                      FORGOT?
                    </a>
                  </div>
                  <div className="relative">
                    <Input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      placeholder="•••••••••••"
                      className="pr-9"
                      autoComplete="current-password"
                      aria-invalid={!!form.formState.errors.password}
                      {...form.register('password')}
                    />
                    <div className="absolute inset-y-0 right-0.5 flex w-7 items-center justify-center">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        className="text-muted-foreground hover:text-foreground active:translate-y-0!"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff /> : <Eye />}
                      </Button>
                    </div>
                  </div>
                  {form.formState.errors.password && <FieldError errors={[form.formState.errors.password]} />}
                </Field>
              </FieldGroup>

              <Separator />

              <FieldGroup className="gap-3">
                <Field>
                  <Button type="submit" disabled={form.formState.isSubmitting}>
                    {form.formState.isSubmitting ? 'Logging in...' : 'Login'}
                  </Button>
                </Field>
                <Field>
                  <div className="text-muted-foreground dark:text-muted-foreground dark:bg-input/30 bg-[#FAFAFA] py-4 text-center text-xs">
                    Don't have an account?{' '}
                    <a href="/" className="text-primary underline-offset-4 hover:underline dark:text-cyan-600">
                      Request Access
                    </a>
                  </div>
                </Field>
              </FieldGroup>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default Signin;
