import { ArrowLeft } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';

/**
 * Returns to where the user came from, with its filters and page. When they
 * opened this page directly, as in a new tab, it goes to `fallback`.
 */
export function BackButton({ fallback }: { fallback: string }) {
  const navigate = useNavigate();
  const { key } = useLocation();
  // The router gives the first page of a tab this key
  const isFirstPage = key === 'default';
  return (
    <Button
      variant="outline"
      size="icon"
      aria-label="Back"
      title="Back"
      onClick={() => void (isFirstPage ? navigate(fallback) : navigate(-1))}
    >
      <ArrowLeft className="rtl:rotate-180" />
    </Button>
  );
}
