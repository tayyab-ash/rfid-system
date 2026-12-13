import { useState } from 'react';
import { columnVisibilityFeature, tableFeatures, useTable, type ColumnDef, type RowData } from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ChevronsUpDown, SlidersHorizontal, X } from 'lucide-react';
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
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Pager } from './pager';
import { ErrorState, MessageState } from './states';
import { useRowClick } from './use-row-click';
import { PAGE_SIZES, type TableParams } from './use-table-params';

const features = tableFeatures({ columnVisibilityFeature });

/**
 * Set `sortable` when the API can sort by the column; its `id` is then sent as
 * the sort field. Set `enableHiding: false` to keep a column always visible, and
 * `isRowHeader` on the one that names the row.
 */
export type DataColumn<T extends RowData> = ColumnDef<typeof features, T> & {
  id: string;
  sortable?: boolean;
  isRowHeader?: boolean;
};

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
  /** What a click anywhere on a row opens: an address, or something to call. */
  getRowAction?: (row: T) => string | (() => void) | undefined;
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
  /** Adds checkboxes. A bar with the `actions` appears while rows are selected. */
  selection?: {
    ids: ReadonlySet<string>;
    onChange: (ids: ReadonlySet<string>) => void;
    actions: React.ReactNode;
  };
};

const NO_ROWS: never[] = [];

/** "Showing 21–40 of 471" */
function describeRange(data: { items: unknown[]; total: number } | undefined, { page, pageSize }: TableParams): string {
  if (!data) return 'Loading…';
  if (data.items.length === 0) return `${data.total.toLocaleString()} in total`;
  const first = (page - 1) * pageSize + 1;
  const last = first + data.items.length - 1;
  return `Showing ${first.toLocaleString()}–${last.toLocaleString()} of ${data.total.toLocaleString()}`;
}

/** A table whose paging and sorting are done by the API. */
export function DataTable<T extends RowData>(props: DataTableProps<T>) {
  const { columns, data, params, onParamsChange } = props;
  const [preferences, savePreferences] = usePreferences(props.tableId);
  const rowClick = useRowClick();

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
  const rowHeader = columns.find((column) => column.isRowHeader)?.id;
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
    <section aria-label={props.label} className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {props.toolbar}
        <span className="text-muted-foreground ms-auto px-2 text-xs tabular-nums">{describeRange(data, params)}</span>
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

      {selection && selection.ids.size > 0 && (
        <div
          role="toolbar"
          aria-label="Selected rows"
          // Always dark, so it stands out. Its buttons take their color from it.
          className="flex flex-wrap items-center gap-2 rounded-lg bg-[#1b1f1d] px-4 py-2 text-sm text-white dark:border [&_button]:border-white/30 [&_button]:bg-transparent [&_button]:text-white [&_button]:outline-white [&_button:hover]:bg-white/15"
        >
          <span className="me-auto font-medium tabular-nums">{selection.ids.size} selected</span>
          {selection.actions}
          <Button variant="ghost" size="icon-sm" aria-label="Clear" onClick={() => selection.onChange(new Set())}>
            <X />
          </Button>
        </div>
      )}

      <div className="panel overflow-hidden">
        <Table aria-busy={props.isFetching}>
          <TableHeader>
            {table.getHeaderGroups().map((group) => (
              <TableRow key={group.id} className="hover:bg-transparent">
                {selection && (
                  <TableHead className="w-10">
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
                    <TableHead key={header.id} aria-sort={isSorted ? ariaSort : undefined}>
                      {sortable.has(header.column.id) ? (
                        <Button
                          variant="ghost"
                          size="xs"
                          className="-ms-2 text-[0.75rem] tracking-[0.04em] uppercase"
                          onClick={() => sortBy(header.column.id)}
                        >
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
                  <TableCell colSpan={columnCount}>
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
              <TableRow
                key={row.id}
                data-state={selection?.ids.has(row.id) ? 'selected' : undefined}
                {...rowClick(props.getRowAction?.(row.original))}
              >
                {selection && (
                  <TableCell>
                    <Checkbox
                      aria-label="Select row"
                      checked={selection.ids.has(row.id)}
                      onCheckedChange={(checked) => select([row.id], checked)}
                    />
                  </TableCell>
                )}
                {row.getVisibleCells().map((cell) => {
                  const isRowHeader = cell.column.id === rowHeader;
                  return (
                    <TableCell
                      key={cell.id}
                      isRowHeader={isRowHeader}
                      className={cn('tabular-nums', preferences.compact && 'py-1.5')}
                    >
                      <table.FlexRender cell={cell} />
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-3">
        <label className="text-muted-foreground flex items-center gap-2 text-xs">
          Rows per page
          <NativeSelect
            value={params.pageSize}
            onChange={(event) => onParamsChange({ pageSize: Number(event.target.value) })}
          >
            {PAGE_SIZES.map((size) => (
              <NativeSelectOption key={size} value={size}>
                {size}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </label>
        <Pager page={params.page} pageCount={pageCount} onChange={(page) => onParamsChange({ page })} />
      </footer>
    </section>
  );
}
