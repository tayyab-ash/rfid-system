import { useState } from 'react';
import { EditPanel } from '@/components/shared/edit-panel';
import { ErrorState } from '@/components/shared/states';
import { Skeleton } from '@/components/ui/skeleton';
import { useDesignHtml, useReplaceDesignFile, type Design } from './api';
import { restoreFiles, shortenFiles, toHtmlFile } from './design-files';
import { HtmlField } from './html-field';

type EditHtmlFormProps = { design: Design; onClose: () => void };

/** Opens the saved HTML of a design. Cards printed from now on use what is saved here. */
export function EditHtmlForm({ design, onClose }: EditHtmlFormProps) {
  const saved = useDesignHtml(design);
  const replace = useReplaceDesignFile(design.id);
  /** Null until something is typed. */
  const [typed, setTyped] = useState<string | null>(null);
  const [isMissing, setMissing] = useState(false);
  const { html, files } = saved.data ?? { html: '', files: [] };
  const value = typed ?? html;

  return (
    <EditPanel
      title={`Edit ${design.name}`}
      description={
        design.usedBy.length > 0
          ? `Used for ${design.usedBy.join(', ')}. Changes apply to everything printed from now on.`
          : 'Changes apply to everything printed from now on.'
      }
      submitLabel="Save design"
      isPending={replace.isPending || !saved.data}
      error={replace.error}
      isWide
      onSubmit={(event) => {
        event.preventDefault();
        if (!value.trim()) setMissing(true);
        else replace.mutate(toHtmlFile(restoreFiles(value, files)), { onSuccess: onClose });
      }}
      onClose={onClose}
    >
      {saved.isPending && <Skeleton className="h-[60svh]" />}
      {saved.isError && <ErrorState error={saved.error} onRetry={() => void saved.refetch()} />}
      {saved.data && (
        <HtmlField
          value={value}
          onChange={(next) => {
            setTyped(next);
            setMissing(false);
          }}
          isMissing={isMissing}
          hint={
            files.length > 0
              ? 'Names such as saved-file-1 stand for the images and fonts of this design. Keep them where they are used.'
              : 'Styles go in the <style> element. To use your own images, use "Replace file" with a ZIP.'
          }
        />
      )}
    </EditPanel>
  );
}
