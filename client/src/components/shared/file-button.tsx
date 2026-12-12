import { useRef } from 'react';
import { Button } from '@/components/ui/button';

type FileButtonProps = Omit<React.ComponentProps<typeof Button>, 'onClick'> & {
  /** Accepted types, such as "image/png,image/jpeg" or ".csv". */
  accept: string;
  onFile: (file: File) => void;
};

/** A button that opens the file picker. */
export function FileButton({ accept, onFile, ...button }: FileButtonProps) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button type="button" {...button} onClick={() => input.current?.click()} />
      <input
        ref={input}
        type="file"
        accept={accept}
        hidden
        data-testid="file-input"
        onChange={(event) => {
          const file = event.target.files?.[0];
          // Cleared so that choosing the same file again still counts
          event.target.value = '';
          if (file) onFile(file);
        }}
      />
    </>
  );
}
