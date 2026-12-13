import { useState } from 'react';
import { columnVisibilityFeature, tableFeatures, useTable, type ColumnDef, type RowData } from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown, SlidersHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { ErrorState, MessageState } from './states';
import { PAGE_SIZES, type TableParams } from './use-table-params';

const features = tableFeatures({ columnVisibilityFeature });

/**
 * Set `sortable` when the API can sort by the column; its `id` is then sent as
 * the sort field. Set `enableHiding: false` to keep a column always visible.
 */
export type DataColumn<T extends RowData> = ColumnDef<typeof features, T> & { id: string; sortable?: boolean };

type Preferences = { hidden: string[]; compact: boolean };

function usePreferences(tableId: string) {
  const key = `table:${tableId}`;
  const [preferences, setPreferences] = useState<Preferences>(() => {
    const fallback = { hidden: [], compact: false };
    try {
      return { ...fallback, ...(JSON.parse(localStorage.getItem(key) ?? '{}') as Partial<Preferences>) };
    } catch {
      return fallback;
    }
  });
  const save = (next: Preferences) => {
    localStorage.setItem(key, JSON.stringify(next));
    setPreferences(next);
  };
  return [preferences, save] as const;
}

type DataTableProps<T extends RowData> = {
  /** Names the stored column and density choices. */
  tableId: string;
  /** Describes the table to screen readers. */
  label: string;
  columns: DataColumn<T>[];
  getRowId: (row: T) => string;
  data: { items: T[]; total: number } | undefined;
  error: Error | null;
  isFetching: boolean;
  onRetry: () => void;
  params: TableParams;
  onParamsChange: (changes: Partial<TableParams>) => void;
  empty: { title: string; description?: string };
  toolbar?: React.ReactNode;
  /** Menus next to "View", such as saved views and export. */
  tools?: React.ReactNode;
  /** Adds checkboxes. `actions` replace the toolbar while rows are selected. */
  selection?: {
    ids: ReadonlySet<string>;
    onChange: (ids: ReadonlySet<string>) => void;
    actions: React.ReactNode;
  };
};

const NO_ROWS: never[] = [];

/** A table whose paging and sorting are done by the API. */
export function DataTable<T extends RowData>(props: DataTableProps<T>) {
  const { columns, data, params, onParamsChange } = props;
  const [preferences, savePreferences] = usePreferences(props.tableId);

  const table = useTable({
    features,
    columns,
    data: data?.items ?? (NO_ROWS as T[]),
    getRowId: props.getRowId,
    state: {
      columnVisibility: Object.fromEntries(preferences.hidden.map((id) => [id, false])),
    },
  });

  const sortable = new Set(columns.filter((column) => column.sortable).map((column) => column.id));
  const sortBy = (id: string) => {
    const isAscending = params.sort === id && params.order === 'asc';
    onParamsChange({ sort: id, order: isAscending ? 'desc' : 'asc' });
  };
  const toggleColumn = (id: string, visible: boolean) => {
    const others = preferences.hidden.filter((hidden) => hidden !== id);
    savePreferences({ ...preferences, hidden: visible ? others : [...others, id] });
  };

  const { selection } = props;
  const pageIds = data?.items.map(props.getRowId) ?? [];
  const selectedOnPage = pageIds.filter((id) => selection?.ids.has(id)).length;
  const select = (ids: string[], selected: boolean) => {
    const next = new Set(selection?.ids);
    for (const id of ids) {
      if (selected) next.add(id);
      else next.delete(id);
    }
    selection?.onChange(next);
  };

  const columnCount = table.getVisibleLeafColumns().length + (selection ? 1 : 0);
  const pageCount = Math.max(1, Math.ceil((data?.total ?? 0) / params.pageSize));

  if (props.error && !data) return <ErrorState error={props.error} onRetry={props.onRetry} />;

  return (
    <section aria-label={props.label} className="bg-card rounded-lg border">
      <div className="flex items-center gap-2 border-b px-3 py-2">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          {selection && selection.ids.size > 0 ? (
            <>
              <span className="font-medium tabular-nums">{selection.ids.size} selected</span>
              {selection.actions}
              <Button variant="ghost" size="sm" onClick={() => selection.onChange(new Set())}>
                Clear
              </Button>
            </>
          ) : (
            props.toolbar
          )}
        </div>
        {props.tools}
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="ghost" size="sm" />}>
            <SlidersHorizontal /> View
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuGroup>
              <DropdownMenuLabel>Columns</DropdownMenuLabel>
              {table
                .getAllLeafColumns()
                .filter((column) => column.getCanHide())
                .map((column) => (
                  <DropdownMenuCheckboxItem
                    key={column.id}
                    checked={column.getIsVisible()}
                    onCheckedChange={(visible) => toggleColumn(column.id, visible)}
                  >
                    {String(column.columnDef.header)}
                  </DropdownMenuCheckboxItem>
                ))}
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuCheckboxItem
              checked={preferences.compact}
              onCheckedChange={(compact) => savePreferences({ ...preferences, compact })}
            >
              Compact rows
            </DropdownMenuCheckboxItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <Table aria-busy={props.isFetching}>
        <TableHeader>
          {table.getHeaderGroups().map((group) => (
            <TableRow key={group.id} className="hover:bg-transparent">
              {selection && (
                <TableHead className="w-10 px-3">
                  <Checkbox
                    aria-label="Select all on this page"
                    checked={pageIds.length > 0 && selectedOnPage === pageIds.length}
                    indeterminate={selectedOnPage > 0 && selectedOnPage < pageIds.length}
                    onCheckedChange={(checked) => select(pageIds, checked)}
                  />
                </TableHead>
              )}
              {group.headers.map((header) => {
                const isSorted = params.sort === header.column.id;
                const SortIcon = !isSorted ? ChevronsUpDown : params.order === 'asc' ? ArrowUp : ArrowDown;
                const ariaSort = params.order === 'asc' ? 'ascending' : 'descending';
                return (
                  <TableHead key={header.id} aria-sort={isSorted ? ariaSort : undefined} className="px-3">
                    {sortable.has(header.column.id) ? (
                      <Button variant="ghost" size="sm" className="-ms-2.5" onClick={() => sortBy(header.column.id)}>
                        <table.FlexRender header={header} />
                        <SortIcon className={cn(!isSorted && 'text-muted-foreground/60')} />
                      </Button>
                    ) : (
                      <table.FlexRender header={header} />
                    )}
                  </TableHead>
                );
              })}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {!data &&
            Array.from({ length: 5 }, (_, row) => (
              <TableRow key={row}>
                <TableCell colSpan={columnCount} className="px-3 py-3">
                  <Skeleton className="h-4 w-full" />
                </TableCell>
              </TableRow>
            ))}
          {data?.items.length === 0 && (
            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={columnCount}>
                <MessageState {...props.empty} />
              </TableCell>
            </TableRow>
          )}
          {table.getRowModel().rows.map((row) => (
            <TableRow key={row.id} data-state={selection?.ids.has(row.id) ? 'selected' : undefined}>
              {selection && (
                <TableCell className="px-3">
                  <Checkbox
                    aria-label="Select row"
                    checked={selection.ids.has(row.id)}
                    onCheckedChange={(checked) => select([row.id], checked)}
                  />
                </TableCell>
              )}
              {row.getVisibleCells().map((cell) => (
                <TableCell key={cell.id} className={cn('px-3 tabular-nums', preferences.compact ? 'py-1' : 'py-2.5')}>
                  <table.FlexRender cell={cell} />
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <footer className="text-muted-foreground flex flex-wrap items-center justify-between gap-3 border-t px-3 py-2 text-xs tabular-nums">
        <span>{data ? `${data.total.toLocaleString()} total` : 'Loading…'}</span>
        <div className="flex items-center gap-4">
          <label className="flex items-center gap-2">
            Rows per page
            <select
              className="border-input bg-background text-foreground focus-visible:ring-ring h-7 rounded-md border px-1.5 outline-none focus-visible:ring-2"
              value={params.pageSize}
              onChange={(event) => onParamsChange({ pageSize: Number(event.target.value) })}
            >
              {PAGE_SIZES.map((size) => (
                <option key={size}>{size}</option>
              ))}
            </select>
          </label>
          <span>
            Page {params.page} of {pageCount}
          </span>
          <div className="flex gap-1">
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Previous page"
              disabled={params.page <= 1}
              onClick={() => onParamsChange({ page: Math.min(params.page - 1, pageCount) })}
            >
              <ChevronLeft className="rtl:rotate-180" />
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Next page"
              disabled={params.page >= pageCount}
              onClick={() => onParamsChange({ page: params.page + 1 })}
            >
              <ChevronRight className="rtl:rotate-180" />
            </Button>
          </div>
        </div>
      </footer>
    </section>
  );
}
