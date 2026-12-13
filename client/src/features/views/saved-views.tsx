import { useState } from 'react';
import { Bookmark } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { ReasonDialog } from '@/components/shared/reason-dialog';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useDeleteView, useSaveView, useViews } from './api';

/** The same filters always give the same text, whatever order they were chosen in. */
function toQuery(search: URLSearchParams): string {
  const query = new URLSearchParams(search);
  query.delete('page');
  query.delete('import'); // an open dialog, not a filter
  query.sort();
  return query.toString();
}

/** Gives the filters of a table a name. Works because useTableParams keeps them in the address. */
export function SavedViews({ table }: { table: string }) {
  const [search, setSearch] = useSearchParams();
  const { data: views = [] } = useViews(table);
  const save = useSaveView();
  const remove = useDeleteView();
  const [isNaming, setNaming] = useState(false);
  const query = toQuery(search);
  const current = views.find((view) => view.query === query);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" size="sm" aria-label="Saved views" />}>
          <Bookmark className={current && 'fill-current'} />
          <span className="max-w-32 truncate max-sm:hidden">{current?.name ?? 'Views'}</span>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          {views.length === 0 && (
            <p className="text-muted-foreground px-2 py-2 text-xs">
              Set filters or a sorting you use often, then save them here.
            </p>
          )}
          {views.map((view) => (
            <DropdownMenuCheckboxItem
              key={view.id}
              checked={view.id === current?.id}
              // Choosing the current view again clears it
              onCheckedChange={(isOn) => setSearch(new URLSearchParams(isOn ? view.query : ''))}
              closeOnClick
            >
              <span className="truncate">{view.name}</span>
            </DropdownMenuCheckboxItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem disabled={!query || !!current} onClick={() => setNaming(true)}>
            Save current view…
          </DropdownMenuItem>
          {current && (
            <DropdownMenuItem variant="destructive" onClick={() => remove.mutate(current)}>
              <span className="truncate">Delete “{current.name}”</span>
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {isNaming && (
        <ReasonDialog
          title="Save this view"
          description="Keeps the filters and sorting you see now. Only you can see it. A view with the same name is replaced."
          label="Name"
          confirmLabel="Save view"
          variant="default"
          maxLength={60}
          isRequired
          isPending={save.isPending}
          onConfirm={(name) => save.mutate({ table, name, query }, { onSuccess: () => setNaming(false) })}
          onClose={() => setNaming(false)}
        />
      )}
    </>
  );
}
