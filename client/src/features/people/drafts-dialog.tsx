import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { formatDateTime } from '@/lib/format';
import { draftTitle, useDraftActions, type PersonDraft } from './drafts';

type DraftsDialogProps = {
  typeId: string;
  drafts: PersonDraft[];
  onOpenDraft: (draft: PersonDraft) => void;
  onClose: () => void;
};

/** People this user started to add: to finish or to throw away. */
export function DraftsDialog({ typeId, drafts, onOpenDraft, onClose }: DraftsDialogProps) {
  const actions = useDraftActions(typeId);
  // Deleting asks once more, on the row itself
  const [asking, setAsking] = useState<string | 'all' | null>(null);
  const [isDeleting, setDeleting] = useState(false);

  const remove = async (ids: string[]) => {
    setDeleting(true);
    try {
      await Promise.all(ids.map((id) => actions.remove(id)));
      toast.success(ids.length === 1 ? 'Draft deleted' : `${ids.length} drafts deleted`);
      if (ids.length === drafts.length) onClose();
    } catch {
      toast.error('The drafts could not all be deleted. Try again.');
    } finally {
      setDeleting(false);
      setAsking(null);
    }
  };

  return (
    <Dialog title="Drafts" description="Not added yet. Open one to finish it." size="md" onClose={onClose}>
      <ul className="-my-2 divide-y">
        {drafts.map((draft) => {
          const title = draftTitle(draft);
          return (
            <li key={draft.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{title}</span>
                <span className="text-subtle text-xs">Saved {formatDateTime(draft.updatedAt)}</span>
              </span>
              {asking === draft.id ? (
                <span className="flex items-center gap-2">
                  <span className="text-xs">Delete this draft?</span>
                  <Button variant="destructive" size="sm" disabled={isDeleting} onClick={() => void remove([draft.id])}>
                    Delete
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setAsking(null)}>
                    Keep
                  </Button>
                </span>
              ) : (
                <span className="flex items-center gap-1">
                  <Button variant="outline" size="sm" onClick={() => onOpenDraft(draft)}>
                    Open
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Delete the draft of ${title}`}
                    title="Delete draft"
                    onClick={() => setAsking(draft.id)}
                  >
                    <Trash2 />
                  </Button>
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {drafts.length > 1 && (
        <div className="mt-4 flex items-center justify-end gap-2 border-t pt-4">
          {asking === 'all' ? (
            <>
              <span className="text-xs">Delete all {drafts.length} drafts? This cannot be undone.</span>
              <Button
                variant="destructive"
                size="sm"
                disabled={isDeleting}
                onClick={() => void remove(drafts.map(({ id }) => id))}
              >
                Delete all
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setAsking(null)}>
                Keep
              </Button>
            </>
          ) : (
            <Button variant="ghost" size="sm" className="text-destructive" onClick={() => setAsking('all')}>
              Delete all drafts
            </Button>
          )}
        </div>
      )}
    </Dialog>
  );
}
