import { DataTable } from '@/components/shared/data-table';
import { ExportMenu } from '@/components/shared/export-menu';
import { PageHeader } from '@/components/shared/page-header';
import { FilterSelect, SearchBox } from '@/components/shared/table-filters';
import { useTableParams } from '@/components/shared/use-table-params';
import { useCan } from '@/features/auth/current-user';
import { SavedViews } from '@/features/views/saved-views';
import { useCards } from './api';
import { cardColumns } from './card-columns';
import { CardTypeFilter, DepartmentFilter } from './card-filters';
import { KIND_OPTIONS, PRIORITY_OPTIONS, STATUS_OPTIONS } from './card-labels';

const FILTERS = ['q', 'status', 'kind', 'priority', 'cardTypeId', 'departmentId'] as const;
const COLUMNS = cardColumns(
  'person',
  'status',
  'cardType',
  'department',
  'priority',
  'cardNumber',
  'rfidNumber',
  'createdAt',
);

export function CardsPage() {
  const can = useCan();
  const [params, setParams] = useTableParams({ sort: 'createdAt', order: 'desc', filters: FILTERS });
  const cards = useCards(params);
  return (
    <>
      <PageHeader title="All cards" description="Every card, from request to the end of its life." />
      <DataTable
        tableId="cards"
        label="Cards"
        columns={COLUMNS}
        getRowId={(card) => card.id}
        getRowAction={(card) => `/cards/${card.id}`}
        data={cards.data}
        error={cards.error}
        isFetching={cards.isFetching}
        onRetry={() => void cards.refetch()}
        params={params}
        onParamsChange={setParams}
        empty={
          FILTERS.some((filter) => params[filter])
            ? { title: 'No cards match', description: 'Try another search or clear the filters.' }
            : { title: 'No cards yet', description: 'Open a person and choose "Request card" to start.' }
        }
        tools={
          <>
            <SavedViews table="cards" />
            {can('data.export') && <ExportMenu path="/cards" params={params} />}
          </>
        }
        toolbar={
          <>
            <SearchBox label="Search name, ID, card or RFID" value={params.q} onChange={(q) => setParams({ q })} />
            <FilterSelect
              label="All statuses"
              value={params.status}
              options={STATUS_OPTIONS}
              onChange={(status) => setParams({ status })}
            />
            <CardTypeFilter value={params.cardTypeId} onChange={(cardTypeId) => setParams({ cardTypeId })} />
            <FilterSelect
              label="First and reprints"
              value={params.kind}
              options={KIND_OPTIONS}
              onChange={(kind) => setParams({ kind })}
            />
            <DepartmentFilter value={params.departmentId} onChange={(departmentId) => setParams({ departmentId })} />
            <FilterSelect
              label="Any priority"
              value={params.priority}
              options={PRIORITY_OPTIONS}
              onChange={(priority) => setParams({ priority })}
            />
          </>
        }
      />
    </>
  );
}
