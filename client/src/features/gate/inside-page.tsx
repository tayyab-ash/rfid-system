import { Printer } from 'lucide-react';
import { Link } from 'react-router-dom';
import { DataTable, type DataColumn } from '@/components/shared/data-table';
import { ExportMenu } from '@/components/shared/export-menu';
import { PageHeader } from '@/components/shared/page-header';
import { FilterSelect, SearchBox } from '@/components/shared/table-filters';
import { useTableParams } from '@/components/shared/use-table-params';
import { buttonVariants } from '@/components/ui/button';
import { useCan } from '@/features/auth/current-user';
import { CardPerson } from '@/features/cards/card-bits';
import { useLookupOptions } from '@/features/lookups/api';
import { usePermittedTypes } from '@/features/person-types/api';
import { formatDateTime } from '@/lib/format';
import { usePresence, type Presence } from './presence-api';

const FILTERS = ['q', 'typeId', 'departmentId'] as const;

/** Who is inside now, from the gates that record entries and exits. */
export function InsidePage() {
  const can = useCan();
  const types = usePermittedTypes('scan.read');
  const { data: departments } = useLookupOptions('departments');
  const [params, setParams] = useTableParams({ sort: 'enteredAt', order: 'desc', filters: FILTERS });
  const presence = usePresence(params);

  const pathOf = ({ id, person }: Presence) => {
    const type = types.find((one) => one.id === person.typeId);
    return type && can('person.read', type.id) ? `/people/${type.key}/${id}` : undefined;
  };
  const columns: DataColumn<Presence>[] = [
    {
      id: 'fullName',
      header: 'Person',
      sortable: true,
      enableHiding: false,
      isRowHeader: true,
      cell: ({ row: { original } }) => {
        const path = pathOf(original);
        const person = <CardPerson person={original.person} />;
        return path ? (
          <Link to={path} className="block underline-offset-4 hover:underline">
            {person}
          </Link>
        ) : (
          person
        );
      },
    },
    { id: 'type', header: 'Type', cell: ({ row }) => row.original.typeName },
    { id: 'department', header: 'Department', cell: ({ row }) => row.original.person.departmentName },
    {
      id: 'enteredAt',
      header: 'Inside since',
      sortable: true,
      cell: ({ row }) => formatDateTime(row.original.enteredAt),
    },
    { id: 'place', header: 'Came in at', cell: ({ row }) => row.original.deviceName ?? 'Gate screen' },
    { id: 'phone', header: 'Phone', cell: ({ row }) => row.original.phone },
  ];
  const isFiltered = FILTERS.some((name) => params[name]);

  return (
    <>
      <PageHeader
        title="Inside now"
        description="People who came in and have not left. The list keeps itself up to date."
        actions={
          <Link to="/inside/print" className={buttonVariants({ variant: 'outline' })}>
            <Printer /> Evacuation list
          </Link>
        }
      />
      <DataTable
        tableId="inside"
        label="People inside"
        columns={columns}
        getRowId={(row) => row.id}
        getRowAction={pathOf}
        data={presence.data}
        error={presence.error}
        isFetching={presence.isFetching}
        onRetry={() => void presence.refetch()}
        params={params}
        onParamsChange={setParams}
        empty={
          isFiltered
            ? { title: 'Nobody matches', description: 'Try another name or clear a filter.' }
            : {
                title: 'Nobody is inside',
                description: 'People appear here when a gate that is set to entry, or to entry and exit, lets them in.',
              }
        }
        tools={can('data.export') && <ExportMenu path="/presence" params={params} />}
        toolbar={
          <>
            <SearchBox label="Search name or ID" value={params.q} onChange={(q) => setParams({ q })} />
            {types.length > 1 && (
              <FilterSelect
                label="All types"
                value={params.typeId}
                options={types.map(({ id, pluralName }) => ({ value: id, label: pluralName }))}
                onChange={(typeId) => setParams({ typeId })}
              />
            )}
            <FilterSelect
              label="Any department"
              value={params.departmentId}
              options={(departments ?? []).map(({ id, name }) => ({ value: id, label: name }))}
              onChange={(departmentId) => setParams({ departmentId })}
            />
          </>
        }
      />
    </>
  );
}
