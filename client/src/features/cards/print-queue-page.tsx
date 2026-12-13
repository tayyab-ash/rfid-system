import { useState } from 'react';
import { Check, Download } from 'lucide-react';
import { DataTable, type DataColumn } from '@/components/shared/data-table';
import { PageHeader } from '@/components/shared/page-header';
import { SearchBox } from '@/components/shared/table-filters';
import { useTableParams } from '@/components/shared/use-table-params';
import { Button } from '@/components/ui/button';
import { formatDateTime } from '@/lib/format';
import { useCards, useDownloadPrintFile, useMarkPrinted, type Card } from './api';
import { cardColumns } from './card-columns';
import { CardTypeFilter, DepartmentFilter } from './card-filters';

const MAX_SELECTION = 100;
const NOTHING: ReadonlySet<string> = new Set();

const BASE_COLUMNS: DataColumn<Card>[] = [
  ...cardColumns('person', 'cardType', 'priority', 'department'),
  {
    id: 'photo',
    header: 'Photo',
    cell: ({ row }) =>
      row.original.person.photoVersion ? 'Yes' : <span className="text-warning font-medium">No photo</span>,
  },
  {
    id: 'downloadedAt',
    header: 'Downloaded',
    cell: ({ row }) =>
      row.original.downloadedAt ? (
        formatDateTime(row.original.downloadedAt)
      ) : (
        <span className="text-muted-foreground">Not yet</span>
      ),
  },
  ...cardColumns('createdAt').map((column) => ({ ...column, sortable: false })),
];

export function PrintQueuePage() {
  const [params, setParams] = useTableParams({
    sort: 'priority',
    order: 'asc',
    filters: ['q', 'cardTypeId', 'departmentId'] as const,
  });
  const cards = useCards({ ...params, queue: 'printable' });
  const download = useDownloadPrintFile();
  const markPrinted = useMarkPrinted();
  const [selected, setSelected] = useState(NOTHING);
  const ids = [...selected];
  const isTooMany = ids.length > MAX_SELECTION;
  const actionsColumn: DataColumn<Card> = {
    id: 'actions',
    header: () => <span className="sr-only">Actions</span>,
    enableHiding: false,
    cell: ({ row: { original: card } }) => (
      <div className="flex justify-end gap-1">
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={`Download PDF of ${card.person.fullName}`}
          title="Download PDF"
          disabled={download.isPending}
          onClick={() => download.mutate([card.id])}
        >
          <Download />
        </Button>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={`Mark the card of ${card.person.fullName} as printed`}
          title="Mark as printed"
          disabled={markPrinted.isPending}
          onClick={() => markPrinted.mutate([card.id])}
        >
          <Check />
        </Button>
      </div>
    ),
  };

  return (
    <>
      <PageHeader
        title="Print queue"
        description="Most urgent first. Reprints appear once they are paid. Download the file, print it, then mark the cards as printed."
      />
      <DataTable
        tableId="print-queue"
        label="Print queue"
        columns={[...BASE_COLUMNS, actionsColumn]}
        getRowId={(card) => card.id}
        getRowAction={(card) => `/cards/${card.id}`}
        data={cards.data}
        error={cards.error}
        isFetching={cards.isFetching}
        onRetry={() => void cards.refetch()}
        params={params}
        onParamsChange={setParams}
        empty={
          params.q || params.cardTypeId || params.departmentId
            ? { title: 'No cards match', description: 'Try another search or clear the filters.' }
            : { title: 'Nothing to print', description: 'New requests appear here.' }
        }
        toolbar={
          <>
            <SearchBox label="Search name, ID or card" value={params.q} onChange={(q) => setParams({ q })} />
            <CardTypeFilter value={params.cardTypeId} onChange={(cardTypeId) => setParams({ cardTypeId })} />
            <DepartmentFilter value={params.departmentId} onChange={(departmentId) => setParams({ departmentId })} />
          </>
        }
        selection={{
          ids: selected,
          onChange: setSelected,
          actions: (
            <>
              <Button size="sm" disabled={download.isPending || isTooMany} onClick={() => download.mutate(ids)}>
                <Download /> {download.isPending ? 'Making the PDF…' : 'Download PDF'}
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={markPrinted.isPending || isTooMany}
                onClick={() => markPrinted.mutate(ids, { onSuccess: () => setSelected(NOTHING) })}
              >
                <Check /> Mark as printed
              </Button>
              {isTooMany && <span className="text-destructive text-xs">Choose at most {MAX_SELECTION} at a time.</span>}
            </>
          ),
        }}
      />
    </>
  );
}
