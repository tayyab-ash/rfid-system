import { lazy, Suspense, useState } from 'react';
import { FileButton } from '@/components/shared/file-button';
import { PhotoOrInitials } from '@/features/people/person-photo';
import { IMAGE_TYPES } from '@/lib/image-types';
import { useMyPhoto, useSendPhoto, type Cardholder } from './api';

const CropPhotoDialog = lazy(async () => ({
  default: (await import('@/features/people/crop-photo-dialog')).CropPhotoDialog,
}));

export function MyPhoto({ cardholder }: { cardholder: Cardholder }) {
  const { version, waitingVersion, refusedReason } = cardholder.photo;
  const current = useMyPhoto('current', version);
  const waiting = useMyPhoto('waiting', waitingVersion);
  const send = useSendPhoto();
  const [cropping, setCropping] = useState<File | null>(null);
  const shape = 'size-28 rounded-lg text-3xl';

  return (
    <section aria-labelledby="photo" className="panel p-6">
      <h2 id="photo" className="mb-4 text-lg font-semibold">
        Photo
      </h2>
      <div className="flex gap-4">
        <figure>
          <PhotoOrInitials photo={current.data} name={cardholder.fullName} className={shape} />
          <figcaption className="text-muted-foreground mt-1 text-xs">{version ? 'In use' : 'No photo yet'}</figcaption>
        </figure>
        {waitingVersion && (
          <figure>
            <PhotoOrInitials photo={waiting.data} name={cardholder.fullName} className={shape} />
            <figcaption className="text-muted-foreground mt-1 text-xs">Waiting for approval</figcaption>
          </figure>
        )}
      </div>
      {refusedReason && (
        <p className="bg-warning-soft text-warning mt-4 rounded-md px-3 py-2.5">
          Your last photo was not accepted: {refusedReason}
        </p>
      )}
      {!cardholder.isBlocked && (
        <>
          <p className="text-muted-foreground mt-4">
            Use a recent photo of your face from the front, on a plain background. The card office checks it first.
            {version && ' A card you already have does not change.'}
          </p>
          <FileButton
            variant="outline"
            className="mt-3"
            accept={IMAGE_TYPES}
            disabled={send.isPending}
            onFile={setCropping}
          >
            {waitingVersion ? 'Send another photo' : 'Send a new photo'}
          </FileButton>
        </>
      )}
      {cropping && (
        <Suspense fallback={null}>
          <CropPhotoDialog
            image={cropping}
            isSaving={send.isPending}
            saveLabel="Send photo"
            onSave={(photo) => send.mutate(photo, { onSuccess: () => setCropping(null) })}
            onClose={() => setCropping(null)}
          />
        </Suspense>
      )}
    </section>
  );
}
