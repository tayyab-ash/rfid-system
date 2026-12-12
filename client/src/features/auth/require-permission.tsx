import { Outlet } from 'react-router-dom';
import { MessageState } from '@/components/shared/states';
import { useCan, type Permission } from './current-user';

export function RequirePermission({ permission }: { permission: Permission }) {
  const can = useCan();
  if (can(permission)) return <Outlet />;
  return (
    <MessageState
      title="You don't have access to this page"
      description="Ask an administrator to add it to your role."
    />
  );
}
