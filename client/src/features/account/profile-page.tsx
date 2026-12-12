import { useState } from 'react';
import { PageHeader } from '@/components/shared/page-header';
import { Button } from '@/components/ui/button';
import { useCurrentUser } from '@/features/auth/current-user';
import { formatDateTime } from '@/lib/format';
import { ChangePasswordForm } from './change-password-form';

export function ProfilePage() {
  const user = useCurrentUser();
  const [isChangingPassword, setChangingPassword] = useState(false);
  const details = [
    ['Name', `${user.firstName} ${user.lastName}`],
    ['Email', user.email],
    ['Phone', user.phone ?? 'Not set'],
    ['Last sign-in', user.lastLoginAt ? formatDateTime(user.lastLoginAt) : 'Not recorded'],
  ];

  return (
    <>
      <PageHeader
        title="Your profile"
        description="An administrator can change these details."
        actions={
          <Button variant="outline" onClick={() => setChangingPassword(true)}>
            Change password
          </Button>
        }
      />
      <dl className="bg-card max-w-2xl divide-y rounded-lg border text-sm">
        {details.map(([label, value]) => (
          <div key={label} className="grid gap-1 px-4 py-3 sm:grid-cols-[10rem_1fr]">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="break-words">{value}</dd>
          </div>
        ))}
      </dl>
      {isChangingPassword && <ChangePasswordForm onClose={() => setChangingPassword(false)} />}
    </>
  );
}
