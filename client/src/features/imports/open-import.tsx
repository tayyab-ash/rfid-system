import { Navigate, useParams } from 'react-router-dom';
import { ErrorState } from '@/components/shared/states';
import { Skeleton } from '@/components/ui/skeleton';
import { usePersonTypes } from '@/features/person-types/api';
import { useImportJob } from './api';

/** For links that know an import but not its person type, such as notifications. */
export function OpenImport() {
  const { id = '' } = useParams();
  const job = useImportJob(id);
  const types = usePersonTypes();
  const type = types.data?.find((candidate) => candidate.id === job.data?.typeId);
  if (type) return <Navigate to={`/people/${type.key}/import?import=${id}`} replace />;
  if (job.isError) return <ErrorState error={job.error} onRetry={() => void job.refetch()} />;
  return <Skeleton className="h-96" />;
}
