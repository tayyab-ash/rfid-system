import { Link } from 'react-router-dom';
import { MessageState } from '@/components/shared/states';
import { buttonVariants } from '@/components/ui/button';

export function NotFoundPage() {
  return (
    <MessageState title="Page not found" description="The address may be wrong, or the page may have moved.">
      <Link to="/" className={buttonVariants({ variant: 'outline' })}>
        Go to the start page
      </Link>
    </MessageState>
  );
}
