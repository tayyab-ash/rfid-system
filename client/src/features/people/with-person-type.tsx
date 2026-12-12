import { useParams } from 'react-router-dom';
import { ErrorState, MessageState } from '@/components/shared/states';
import { Skeleton } from '@/components/ui/skeleton';
import { useCan, type Permission } from '@/features/auth/current-user';
import { usePersonTypes, type PersonType } from '@/features/person-types/api';

type WithPersonTypeProps = { permission: Permission; children: (type: PersonType) => React.ReactNode };

/** Finds the person type named in the address and checks access to it. */
export function WithPersonType({ permission, children }: WithPersonTypeProps) {
  const { typeKey } = useParams();
  const types = usePersonTypes();
  const can = useCan();

  if (types.isPending) return <Skeleton className="h-64" />;
  if (types.isLoadingError) return <ErrorState error={types.error} onRetry={() => void types.refetch()} />;
  const type = types.data?.find(({ key }) => key === typeKey);
  if (!type) return <MessageState title="Page not found" description="This kind of person does not exist." />;
  if (!can(permission, type.id)) {
    return (
      <MessageState
        title="You don't have access to this page"
        description={`Ask an administrator for access to ${type.pluralName.toLowerCase()}.`}
      />
    );
  }
  return children(type);
}
