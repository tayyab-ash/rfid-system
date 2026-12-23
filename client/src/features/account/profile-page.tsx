import { useState } from 'react';
import { PageHeader } from '@/components/shared/page-header';
import { Button } from '@/components/ui/button';
import { useCurrentUser } from '@/features/auth/current-user';
import { formatDateTime } from '@/lib/format';
import { ChangePasswordForm } from './change-password-form';
import { EditProfileForm } from './edit-profile-form';

export function ProfilePage() {
  const user = useCurrentUser();
  const [open, setOpen] = useState<'details' | 'password' | null>(null);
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
        description="Only an administrator can change your email address, because sign-in codes go there."
        actions={
          <>
            <Button variant="outline" onClick={() => setOpen('password')}>
              Change password
            </Button>
            <Button onClick={() => setOpen('details')}>Edit</Button>
          </>
        }
      />
      <dl className="panel max-w-2xl divide-y text-sm">
        {details.map(([label, value]) => (
          <div key={label} className="grid gap-1 px-4 py-3 sm:grid-cols-[10rem_1fr]">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="wrap-break-word">{value}</dd>
          </div>
        ))}
      </dl>
      {open === 'details' && <EditProfileForm onClose={() => setOpen(null)} />}
      {open === 'password' && <ChangePasswordForm onClose={() => setOpen(null)} />}
    </>
  );
}
