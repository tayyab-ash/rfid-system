import { Link } from 'react-router-dom';
import { ExportMenu } from '@/components/shared/export-menu';
import { ErrorState, MessageState } from '@/components/shared/states';
import { FilterSelect } from '@/components/shared/table-filters';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useCan } from '@/features/auth/current-user';
import { useCardTypes } from '@/features/card-types/api';
import { useLookupOptions, type LookupPath } from '@/features/lookups/api';
import { usePermittedTypes, type PersonType } from '@/features/person-types/api';
import { useCardReport, type CardReportQuery, type CardReportRow } from './api';
import { useReportParams } from './use-report-params';

type GroupBy = CardReportQuery['groupBy'];

const GROUPS: Record<GroupBy, { title: string; param: 'programId' | 'departmentId' | 'sessionId'; path: LookupPath }> =
  {
    program: { title: 'Program', param: 'programId', path: 'programs' },
    department: { title: 'Department', param: 'departmentId', path: 'departments' },
    session: { title: 'Session', param: 'sessionId', path: 'academic-sessions' },
  };
const GROUP_KEYS = Object.keys(GROUPS) as GroupBy[];

/** `card` is the filter of the people list that shows exactly these people. */
const COLUMNS = [
  { key: 'people', title: 'People', card: undefined },
  { key: 'neverRequested', title: 'Never requested', card: 'none' },
  { key: 'pending', title: 'To be printed', card: 'PENDING' },
  { key: 'printed', title: 'Needs RFID', card: 'PRINTED' },
  { key: 'assigned', title: 'Ready for delivery', card: 'ASSIGNED' },
  { key: 'delivered', title: 'Delivered', card: 'DELIVERED' },
  { key: 'lost', title: 'Lost', card: 'LOST' },
] as const satisfies { key: keyof CardReportRow; title: string; card: string | undefined }[];

export function CardReport() {
  const types = usePermittedTypes('report.read');
  const [param, setParams] = useReportParams();
  const type = types.find(({ id }) => id === param('typeId')) ?? types[0];
  if (!type) return <Skeleton className="h-64" />;
  return <ReportOfType types={types} type={type} param={param} setParams={setParams} />;
}

type ReportOfTypeProps = {
  types: PersonType[];
  type: PersonType;
  param: ReturnType<typeof useReportParams>[0];
  setParams: ReturnType<typeof useReportParams>[1];
};

function ReportOfType({ types, type, param, setParams }: ReportOfTypeProps) {
  const can = useCan();
  const { data: cardTypes } = useCardTypes();
  const groupBy = GROUP_KEYS.find((key) => key === param('groupBy')) ?? 'program';
  const query: CardReportQuery = {
    typeId: type.id,
    groupBy,
    cardTypeId: param('cardTypeId'),
    ...Object.fromEntries(GROUP_KEYS.map((key) => [GROUPS[key].param, param(GROUPS[key].param)])),
  };
  const report = useCardReport(query);
  const rows = report.data ?? [];
  const canOpenPeople = can('person.read', type.id) && can('card.read', type.id);

  const linkTo = (row: CardReportRow, card: string | undefined) => {
    const filters = Object.entries({
      card,
      cardTypeId: card && query.cardTypeId,
      programId: query.programId,
      departmentId: query.departmentId,
      sessionId: query.sessionId,
      [GROUPS[groupBy].param]: row.id,
    }).filter((entry): entry is [string, string] => !!entry[1]);
    return `/people/${type.key}?${new URLSearchParams(filters).toString()}`;
  };

  return (
    <section aria-label="Cards" className="bg-card rounded-lg border">
      <div className="flex items-center justify-between gap-2 border-b px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          {types.length > 1 && (
            <NativeSelect
              aria-label="Person type"
              value={type.id}
              // Other types have other card types
              onChange={(event) => setParams({ typeId: event.target.value, cardTypeId: '' })}
            >
              {types.map(({ id, pluralName }) => (
                <NativeSelectOption key={id} value={id}>
                  {pluralName}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          )}
          <NativeSelect
            aria-label="One row for each"
            value={groupBy}
            onChange={(event) => setParams({ groupBy: event.target.value })}
          >
            {GROUP_KEYS.map((key) => (
              <NativeSelectOption key={key} value={key}>
                By {GROUPS[key].title.toLowerCase()}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <FilterSelect
            label="All card types"
            value={query.cardTypeId}
            options={(cardTypes ?? [])
              .filter(({ personTypeId }) => personTypeId === type.id)
              .map(({ id, name }) => ({ value: id, label: name }))}
            onChange={(cardTypeId) => setParams({ cardTypeId })}
          />
          {GROUP_KEYS.filter((key) => key !== groupBy).map((key) => (
            <LookupFilter
              key={key}
              {...GROUPS[key]}
              value={param(GROUPS[key].param)}
              onChange={(value) => setParams({ [GROUPS[key].param]: value })}
            />
          ))}
        </div>
        {can('data.export', type.id) && <ExportMenu path="/reports/cards" params={query} />}
      </div>

      {report.isPending && <Skeleton className="m-4 h-40" />}
      {report.isLoadingError && <ErrorState error={report.error} onRetry={() => void report.refetch()} />}
      {report.data && rows.length === 0 && (
        <MessageState title="Nobody matches" description="Choose other filters or add people first." />
      )}
      {rows.length > 0 && (
        <Table aria-busy={report.isFetching}>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="px-3">{GROUPS[groupBy].title}</TableHead>
              {COLUMNS.map(({ key, title }) => (
                <TableHead key={key} className="px-3 text-end">
                  {title}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id ?? 'none'}>
                <TableCell className="px-3 font-medium">
                  {row.name ?? <span className="text-muted-foreground">Not set</span>}
                </TableCell>
                {COLUMNS.map(({ key, card }) => (
                  <TableCell key={key} className="px-3 text-end tabular-nums">
                    {/* The people list cannot filter on "not set" */}
                    {canOpenPeople && row.id && row[key] > 0 ? (
                      <Link to={linkTo(row, card)} className="underline-offset-4 hover:underline">
                        {row[key].toLocaleString()}
                      </Link>
                    ) : (
                      row[key].toLocaleString()
                    )}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableCell className="px-3">All</TableCell>
              {COLUMNS.map(({ key }) => (
                <TableCell key={key} className="px-3 text-end tabular-nums">
                  {rows.reduce((total, row) => total + row[key], 0).toLocaleString()}
                </TableCell>
              ))}
            </TableRow>
          </TableFooter>
        </Table>
      )}
      <p className="text-muted-foreground border-t px-3 py-2 text-xs">
        Counts people. Someone with a lost and a delivered card is in both columns.
        {canOpenPeople && ' Choose a number to see who they are.'}
      </p>
    </section>
  );
}

type LookupFilterProps = {
  title: string;
  path: LookupPath;
  value: string | undefined;
  onChange: (value: string) => void;
};

function LookupFilter({ title, path, value, onChange }: LookupFilterProps) {
  const { data } = useLookupOptions(path);
  return (
    <FilterSelect
      label={`Any ${title.toLowerCase()}`}
      value={value}
      options={(data ?? []).map(({ id, name }) => ({ value: id, label: name }))}
      onChange={onChange}
    />
  );
}
