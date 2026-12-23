import { ErrorState, FullPageSpinner } from '@/components/shared/states';
import { useCardholder } from './api';
import { PortalHome } from './portal-home';
import { PortalSignInForm } from './portal-sign-in';

/** Where cardholders help themselves. Apart from the app of staff, and made for phones. */
export function PortalPage() {
  const cardholder = useCardholder();
  if (cardholder.isPending) return <FullPageSpinner />;
  if (cardholder.isLoadingError) {
    return (
      <main>
        <ErrorState error={cardholder.error} onRetry={() => void cardholder.refetch()} />
      </main>
    );
  }
  return cardholder.data ? <PortalHome cardholder={cardholder.data} /> : <PortalSignInForm />;
}
