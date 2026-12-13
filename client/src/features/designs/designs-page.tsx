import { useState } from 'react';
import { FileUp, TriangleAlert } from 'lucide-react';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { FileButton } from '@/components/shared/file-button';
import { PageHeader } from '@/components/shared/page-header';
import { ErrorState, MessageState } from '@/components/shared/states';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useObjectUrl } from '@/hooks/use-object-url';
import { toApiError } from '@/lib/api/client';
import {
  useDeleteDesign,
  useDesignPreview,
  useDesigns,
  useDownloadDesign,
  useReplaceDesignFile,
  type Design,
} from './api';
import { DESIGN_FILES } from './design-files';
import { DesignGuide } from './design-guide';
import { DesignSettingsForm } from './design-settings-form';
import { EditHtmlForm } from './edit-html-form';
import { ImportDesignForm } from './import-design-form';

export function DesignsPage() {
  const designs = useDesigns();
  const remove = useDeleteDesign();
  const [isImporting, setImporting] = useState(false);
  const [editing, setEditing] = useState<{ design: Design; part: 'html' | 'settings' } | null>(null);
  const [deleting, setDeleting] = useState<Design | null>(null);

  return (
    <>
      <PageHeader
        title="Designs"
        description="How cards and vouchers look, made in HTML. The examples below are filled in with made-up details."
        actions={
          <Button onClick={() => setImporting(true)}>
            <FileUp /> Import design
          </Button>
        }
      />
      {designs.isPending && <Skeleton className="h-96" />}
      {designs.isLoadingError && <ErrorState error={designs.error} onRetry={() => void designs.refetch()} />}
      {designs.data?.length === 0 && (
        <MessageState title="No designs yet" description="Import an HTML file to start printing." />
      )}
      <div className="grid gap-5 xl:grid-cols-2">
        {designs.data?.map((design) => (
          <DesignItem
            key={design.id}
            design={design}
            onEdit={(part) => setEditing({ design, part })}
            onDelete={setDeleting}
          />
        ))}
      </div>
      <DesignGuide />
      {isImporting && <ImportDesignForm onClose={() => setImporting(false)} />}
      {editing?.part === 'html' && <EditHtmlForm design={editing.design} onClose={() => setEditing(null)} />}
      {editing?.part === 'settings' && <DesignSettingsForm design={editing.design} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={!!deleting}
        title={`Delete ${deleting?.name}?`}
        description="This cannot be undone. Download it first if you may need it again."
        confirmLabel="Delete design"
        isPending={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting, { onSettled: () => setDeleting(null) })}
        onClose={() => setDeleting(null)}
      />
    </>
  );
}

type DesignItemProps = {
  design: Design;
  onEdit: (part: 'html' | 'settings') => void;
  onDelete: (design: Design) => void;
};

function DesignItem({ design, onEdit, onDelete }: DesignItemProps) {
  const replace = useReplaceDesignFile(design.id);
  const download = useDownloadDesign();
  const facts = [
    design.kind === 'CARD' ? 'Card' : 'Voucher',
    `${design.widthMm} × ${design.heightMm} mm`,
    design.pageCount === 1 ? '1 page' : `${design.pageCount} pages`,
    design.usedBy.length > 0 && `used for ${design.usedBy.join(', ')}`,
  ].filter(Boolean);
  return (
    <article aria-label={design.name} className="panel flex flex-col">
      <DesignPreview design={design} />
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div>
          <h2 className="text-lg font-semibold">{design.name}</h2>
          <p className="text-muted-foreground text-xs">{facts.join(', ')}</p>
        </div>
        {design.warnings.length > 0 && (
          <div className="text-warning flex gap-2 text-xs">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" />
            <ul className="min-w-0 break-words">
              {design.warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          </div>
        )}
        <div className="mt-auto flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => onEdit('html')}>
            Edit HTML
          </Button>
          <FileButton
            size="sm"
            variant="outline"
            accept={DESIGN_FILES}
            disabled={replace.isPending}
            onFile={(file) => replace.mutate(file)}
          >
            Replace file
          </FileButton>
          <Button size="sm" variant="outline" disabled={download.isPending} onClick={() => download.mutate(design.id)}>
            Download HTML
          </Button>
          <Button size="sm" variant="outline" onClick={() => onEdit('settings')}>
            Name and size
          </Button>
          <Button size="sm" variant="ghost" onClick={() => onDelete(design)}>
            Delete
          </Button>
        </div>
      </div>
    </article>
  );
}

function DesignPreview({ design }: { design: Design }) {
  const preview = useDesignPreview(design);
  const url = useObjectUrl(preview.data);
  return (
    <div className="bg-muted relative grid h-80 place-items-center rounded-t-lg border-b p-4">
      {url && (
        <img
          src={url}
          alt={`Example of ${design.name}`}
          className="absolute inset-0 size-full object-contain p-4 drop-shadow-md"
        />
      )}
      {preview.isPending && <Skeleton className="h-full w-56" />}
      {preview.isError && (
        <div className="text-muted-foreground space-y-2 text-center text-xs">
          <p>{toApiError(preview.error).message}</p>
          <Button size="sm" variant="outline" onClick={() => void preview.refetch()}>
            Try again
          </Button>
        </div>
      )}
    </div>
  );
}
