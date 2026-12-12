import { Navigate } from 'react-router-dom';
import { FullPageSpinner } from '@/components/shared/states';
import { usePersonTypes } from '@/features/person-types/api';
import { useNavigation } from './navigation';

/** Opens the first page this user can use. */
export function StartPage() {
  const types = usePersonTypes();
  const [group] = useNavigation();
  if (types.isPending) return <FullPageSpinner />;
  return <Navigate to={group.items[0].path} replace />;
}
