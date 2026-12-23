import { useObjectUrl } from '@/hooks/use-object-url';
import { tintOf } from '@/lib/tint';
import { cn } from '@/lib/utils';
import { usePhoto, type PhotoOwner } from './api';

/** The person's photo, or their initials when there is none. Size it with className. */
export function PersonPhoto({ person, className }: { person: PhotoOwner; className?: string }) {
  const photo = usePhoto(person);
  return <PhotoOrInitials photo={photo.data} name={person.fullName} className={className} />;
}

type PhotoOrInitialsProps = { photo: Blob | undefined; name: string; className?: string };

export function PhotoOrInitials({ photo, name, className }: PhotoOrInitialsProps) {
  const url = useObjectUrl(photo);
  const shape = cn('shrink-0 overflow-hidden rounded-full', className);

  if (url) return <img src={url} alt={`Photo of ${name}`} className={cn(shape, 'object-cover object-[50%_25%]')} />;
  const initials = name
    .split(' ')
    .map((word) => word.charAt(0))
    .filter((_, index, all) => index === 0 || index === all.length - 1)
    .join('');
  return (
    <span aria-hidden className={cn(shape, tintOf(name), 'grid place-items-center font-semibold select-none')}>
      {initials}
    </span>
  );
}
