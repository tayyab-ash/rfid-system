import { useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import ReactCrop, { centerCrop, makeAspectCrop, type PercentCrop } from 'react-image-crop';
import 'react-image-crop/dist/ReactCrop.css';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { useObjectUrl } from '@/hooks/use-object-url';
import { cropImage } from '@/lib/crop-image';

/** On screen, in pixels. Smaller selections would give an unusable photo. */
const MIN_SELECTION = 48;

type CropPhotoDialogProps = {
  image: Blob;
  isSaving: boolean;
  saveLabel?: string;
  onSave: (photo: File) => void;
  onClose: () => void;
};

/**
 * Shows the whole photo with a box on it, to move and resize. The box is
 * square, like the photo everywhere in the app, so what is chosen here is
 * exactly what is shown. Render it only while open.
 */
export function CropPhotoDialog({ image, isSaving, saveLabel = 'Save photo', onSave, onClose }: CropPhotoDialogProps) {
  const url = useObjectUrl(image);
  const photo = useRef<HTMLImageElement>(null);
  const [selection, setSelection] = useState<PercentCrop>();
  const [isBroken, setBroken] = useState(false);

  const save = async () => {
    if (!url || !photo.current || !selection) return;
    const { naturalWidth, naturalHeight } = photo.current;
    try {
      onSave(
        await cropImage(url, {
          x: (selection.x / 100) * naturalWidth,
          y: (selection.y / 100) * naturalHeight,
          width: (selection.width / 100) * naturalWidth,
          height: (selection.height / 100) * naturalHeight,
        }),
      );
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  return (
    <Dialog
      title="Crop photo"
      description="Drag the box to move it, and its corners to make it larger or smaller."
      size="md"
      onClose={onClose}
    >
      {isBroken ? (
        <p role="alert" className="text-destructive py-8 text-center">
          This image could not be read. Choose another one.
        </p>
      ) : (
        <div className="bg-muted flex min-h-60 items-center justify-center rounded-lg p-4">
          {url ? (
            <ReactCrop
              crop={selection}
              aspect={1}
              minWidth={MIN_SELECTION}
              minHeight={MIN_SELECTION}
              // A click beside the box would otherwise remove it
              keepSelection
              ruleOfThirds
              disabled={isSaving}
              onChange={(_pixels, percent) => setSelection(percent)}
              // The image takes this limit over from here
              className="max-h-[55svh]"
            >
              <img
                ref={photo}
                src={url}
                alt="The photo to crop"
                onLoad={({ currentTarget: { width, height } }) => setSelection(startSelection(width, height))}
                onError={() => setBroken(true)}
              />
            </ReactCrop>
          ) : (
            <Loader2 className="text-muted-foreground size-6 animate-spin" />
          )}
        </div>
      )}
      <div className="mt-6 flex justify-end gap-3">
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button disabled={!selection || isBroken || isSaving} onClick={() => void save()}>
          {isSaving ? 'Saving…' : saveLabel}
        </Button>
      </div>
    </Dialog>
  );
}

/** A starting point in the middle, small enough to see and grab its corners. */
const startSelection = (width: number, height: number): PercentCrop =>
  centerCrop(
    makeAspectCrop({ unit: '%', ...(width < height ? { width: 80 } : { height: 80 }) }, 1, width, height),
    width,
    height,
  );
