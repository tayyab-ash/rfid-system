import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import { usePhoto, type Person } from './api';

/** Gives a Blob an address an <img> can show, and releases it afterwards. */
function useObjectUrl(blob: Blob | undefined): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!blob) return;
    const next = URL.createObjectURL(blob);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the URL is an external resource tied to the blob
    setUrl(next);
    return () => {
      URL.revokeObjectURL(next);
      setUrl(undefined);
    };
  }, [blob]);
  return url;
}

/** The person's photo, or their initials when there is none. Size it with className. */
export function PersonPhoto({ person, className }: { person: Person; className?: string }) {
  const photo = usePhoto(person);
  const url = useObjectUrl(photo.data);
  const shape = cn('bg-secondary text-secondary-foreground shrink-0 overflow-hidden rounded-md', className);

  if (url) return <img src={url} alt={`Photo of ${person.fullName}`} className={cn(shape, 'object-cover')} />;
  const initials = person.fullName
    .split(' ')
    .map((word) => word.charAt(0))
    .filter((_, index, all) => index === 0 || index === all.length - 1)
    .join('');
  return (
    <span aria-hidden className={cn(shape, 'grid place-items-center font-medium select-none')}>
      {initials}
    </span>
  );
}
