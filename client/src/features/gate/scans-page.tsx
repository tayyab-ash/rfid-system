import { X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { DataTable, type DataColumn } from '@/components/shared/data-table';
import { PageHeader } from '@/components/shared/page-header';
import { StatusBadge } from '@/components/shared/status-badge';
import { FilterSelect, SearchBox } from '@/components/shared/table-filters';
import { useTableParams } from '@/components/shared/use-table-params';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useCan } from '@/features/auth/current-user';
import { CardPerson } from '@/features/cards/card-bits';
import { formatDateTime } from '@/lib/format';
import { useDeviceOptions, useScans, type Scan } from './api';
import { RESULT_OPTIONS, SCAN_RESULTS } from './scan-labels';

const FILTERS = ['q', 'result', 'deviceId', 'personId', 'from', 'to'] as const;

export function ScansPage() {
  const can = useCan();
  const [params, setParams] = useTableParams({ sort: 'createdAt', order: 'desc', filters: FILTERS });
  const scans = useScans(params);
  const { data: devices } = useDeviceOptions();

  const columns: DataColumn<Scan>[] = [
    {
      id: 'createdAt',
      header: 'Time',
      sortable: true,
      enableHiding: false,
      cell: ({ row }) => formatDateTime(row.original.createdAt),
    },
    {
      id: 'person',
      header: 'Person',
      enableHiding: false,
      cell: ({ row: { original: scan } }) => {
        if (!scan.person) return <span className="text-muted-foreground">Nobody known</span>;
        const person = <CardPerson person={scan.person} />;
        if (!can('card.read', scan.person.typeId)) return person;
        return (
          <Link to={`/cards/${scan.cardId}`} className="block underline-offset-4 hover:underline">
            {person}
          </Link>
        );
      },
    },
    {
      id: 'result',
      header: 'Result',
      cell: ({ row }) => {
        const { label, tone } = SCAN_RESULTS[row.original.result];
        return <StatusBadge tone={tone}>{label}</StatusBadge>;
      },
    },
    { id: 'department', header: 'Department', cell: ({ row }) => row.original.person?.departmentName },
    {
      id: 'place',
      header: 'Checked at',
      cell: ({ row: { original: scan } }) =>
        scan.deviceName ?? (
          <>
            Gate screen
            {scan.userName && <span className="text-muted-foreground block">{scan.userName}</span>}
          </>
        ),
    },
    { id: 'rfidNumber', header: 'RFID number', cell: ({ row }) => row.original.rfidNumber },
  ];
  const isFiltered = FILTERS.some((name) => params[name]);

  return (
    <>
      <PageHeader title="Scan log" description="Every card checked at a gate. New scans appear by themselves." />
      <DataTable
        tableId="scans"
        label="Scans"
        columns={columns}
        getRowId={(scan) => scan.id}
        data={scans.data}
        error={scans.error}
        isFetching={scans.isFetching}
        onRetry={() => void scans.refetch()}
        params={params}
        onParamsChange={setParams}
        empty={
          isFiltered
            ? { title: 'No scans match', description: 'Try other dates or clear a filter.' }
            : { title: 'No scans yet', description: 'Cards checked at the gate appear here.' }
        }
        toolbar={
          <>
            <SearchBox label="Search name, ID or RFID" value={params.q} onChange={(q) => setParams({ q })} />
            <FilterSelect
              label="All results"
              value={params.result}
              options={RESULT_OPTIONS}
              onChange={(result) => setParams({ result })}
            />
            {!!devices?.length && (
              <FilterSelect
                label="All gates"
                value={params.deviceId}
                options={devices.map(({ id, name }) => ({ value: id, label: name }))}
                onChange={(deviceId) => setParams({ deviceId })}
              />
            )}
            <DateFilter label="From" value={params.from} onChange={(from) => setParams({ from })} />
            <DateFilter label="To" value={params.to} onChange={(to) => setParams({ to })} />
            {params.personId && (
              <Button variant="secondary" size="sm" onClick={() => setParams({ personId: '' })}>
                One person only <X aria-label="Show everyone" />
              </Button>
            )}
          </>
        }
      />
    </>
  );
}

type DateFilterProps = { label: string; value: string | undefined; onChange: (value: string) => void };

function DateFilter({ label, value = '', onChange }: DateFilterProps) {
  return (
    <label className="flex items-center gap-1.5 text-xs">
      {label}
      <Input type="date" className="w-36" value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}
