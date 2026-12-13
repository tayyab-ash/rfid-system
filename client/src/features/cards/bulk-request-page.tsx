import { useState } from 'react';
import { X } from 'lucide-react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CheckRow } from '@/components/shared/check-row';
import { Code } from '@/components/shared/code';
import { DataTable, type DataColumn } from '@/components/shared/data-table';
import { PageHeader } from '@/components/shared/page-header';
import { MessageState } from '@/components/shared/states';
import { FilterSelect, SearchBox } from '@/components/shared/table-filters';
import { useTableParams } from '@/components/shared/use-table-params';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { useCardTypes } from '@/features/card-types/api';
import { useLookupOptions, type LookupPath } from '@/features/lookups/api';
import { usePeople, type Person } from '@/features/people/api';
import { PersonPhoto } from '@/features/people/person-photo';
import { usePermittedTypes, type PersonType } from '@/features/person-types/api';
import { api } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';
import { daysAgo, formatDate } from '@/lib/format';
import { useRefreshCards, type Card } from './api';
import { PersonCardStatus } from './card-bits';
import { checkValidity, PRIORITY_OPTIONS, sessionEnd } from './card-labels';

type BulkResult = components['schemas']['BulkRequestResultDto'];

const MAX_PEOPLE = 500;
const FILTERS = ['typeId', 'cardTypeId', 'everyone', 'q', 'departmentId', 'programId', 'sessionId'] as const;
const NOBODY: ReadonlySet<string> = new Set();

/** First cards for many people at once, such as a new intake. */
export function BulkRequestPage() {
  const types = usePermittedTypes('card.request');
  const [params, setParams] = useTableParams({ sort: 'fullName', order: 'asc', filters: FILTERS });
  const type = types.find(({ id }) => id === params.typeId) ?? types[0];
  return (
    <>
      <PageHeader
        title="Request cards"
        description="First cards for many people at once. Reprints are requested on each person's page."
      />
      {type ? (
        // A new start for each person type: its people, cards and selection differ
        <Requester key={type.id} types={types} type={type} params={params} setParams={setParams} />
      ) : (
        <MessageState title="Nobody to request cards for" description="Add a person type first." />
      )}
    </>
  );
}

type Params = ReturnType<typeof useTableParams<(typeof FILTERS)[number]>>;

function Requester({
  types,
  type,
  params,
  setParams,
}: {
  types: PersonType[];
  type: PersonType;
  params: Params[0];
  setParams: Params[1];
}) {
  const { data: allCardTypes } = useCardTypes();
  const cardTypes = (allCardTypes ?? []).filter((card) => card.isActive && card.personTypeId === type.id);
  const cardType = cardTypes.find(({ id }) => id === params.cardTypeId) ?? cardTypes[0];
  const { data: sessions } = useLookupOptions('academic-sessions');
  const chosenSession = sessions?.find(({ id }) => id === params.sessionId);
  const lastDay = sessionEnd(chosenSession?.name ?? null);

  const [selected, setSelected] = useState(NOBODY);
  const [priority, setPriority] = useState<Card['priority']>('NORMAL');
  const [validTill, setValidTill] = useState('');
  const [validityError, setValidityError] = useState<string | null>(null);
  const [result, setResult] = useState<BulkResult | null>(null);
  const refresh = useRefreshCards();
  const { page, pageSize, sort, order, q, departmentId, programId, sessionId } = params;
  const people = usePeople(type.id, {
    ...{ page, pageSize, sort, order, q, departmentId, programId, sessionId },
    // Only those who do not have this card yet, unless asked otherwise
    ...(!params.everyone && cardType && { card: 'none', cardTypeId: cardType.id }),
  });

  const request = useMutation({
    mutationFn: async () =>
      (
        await api.post<BulkResult>('/cards/bulk', {
          personIds: [...selected],
          cardTypeId: cardType!.id,
          priority,
          validTill,
        })
      ).data,
    onSuccess: (bulk) => {
      setResult(bulk);
      setSelected(NOBODY);
      if (bulk.requested > 0) {
        toast.success(`${bulk.requested === 1 ? '1 card' : `${bulk.requested.toLocaleString()} cards`} requested`);
      }
      void refresh();
    },
  });
  const submit = () => {
    const check = validTill ? checkValidity(validTill, lastDay) : 'Choose until when the cards are valid';
    setValidityError(check === true ? null : check);
    if (check === true) request.mutate();
  };

  const columns: DataColumn<Person>[] = [
    {
      id: 'fullName',
      header: 'Name',
      sortable: true,
      enableHiding: false,
      isRowHeader: true,
      cell: ({ row: { original: person } }) => (
        <span className="flex items-center gap-3">
          <PersonPhoto person={person} className="size-8 text-[0.75rem]" />
          <span>
            <span className="block font-medium">{person.fullName}</span>
            <Code>{person.identifier}</Code>
          </span>
        </span>
      ),
    },
    { id: 'programName', header: 'Program', cell: ({ row }) => row.original.programName },
    { id: 'departmentName', header: 'Department', cell: ({ row }) => row.original.departmentName },
    { id: 'sessionName', header: 'Session', cell: ({ row }) => row.original.sessionName },
    { id: 'state', header: 'Card status', cell: ({ row }) => <PersonCardStatus person={row.original} /> },
  ];

  return (
    <div className="space-y-6">
      <section aria-label="The cards" className="panel grid gap-5 p-6 md:grid-cols-2 xl:grid-cols-4">
        {types.length > 1 && (
          <Choice label="For" id="typeId">
            <NativeSelect
              id="typeId"
              className="w-full"
              value={type.id}
              onChange={(event) => setParams({ typeId: event.target.value, cardTypeId: '' })}
            >
              {types.map(({ id, pluralName }) => (
                <NativeSelectOption key={id} value={id}>
                  {pluralName}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Choice>
        )}
        <Choice label="Card type" id="cardTypeId">
          <NativeSelect
            id="cardTypeId"
            className="w-full"
            value={cardType?.id ?? ''}
            onChange={(event) => setParams({ cardTypeId: event.target.value })}
          >
            {cardTypes.length === 0 && <NativeSelectOption value="">No card types</NativeSelectOption>}
            {cardTypes.map(({ id, name }) => (
              <NativeSelectOption key={id} value={id}>
                {name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Choice>
        <Field data-invalid={!!validityError}>
          <FieldLabel htmlFor="validTill">Valid till</FieldLabel>
          <Input
            id="validTill"
            type="date"
            min={daysAgo(0)}
            max={lastDay ?? undefined}
            aria-invalid={!!validityError}
            value={validTill}
            onChange={(event) => {
              setValidTill(event.target.value);
              setValidityError(null);
            }}
          />
          {validityError ? (
            <FieldError>{validityError}</FieldError>
          ) : (
            <FieldDescription>
              {lastDay
                ? `At most ${formatDate(lastDay)}, when session ${chosenSession?.name} ends.`
                : 'It cannot be later than the end of anyone’s session.'}
            </FieldDescription>
          )}
        </Field>
        <Choice label="Priority" id="priority">
          <NativeSelect
            id="priority"
            className="w-full"
            value={priority}
            onChange={(event) => setPriority(event.target.value as Card['priority'])}
          >
            {PRIORITY_OPTIONS.map(({ value, label }) => (
              <NativeSelectOption key={value} value={value}>
                {label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Choice>
      </section>

      {result && result.problems.length > 0 && (
        <section aria-label="Not requested" className="panel border-warning p-6">
          <div className="mb-3 flex items-start justify-between gap-3">
            <h2 className="text-lg font-semibold">
              {result.problems.length === 1
                ? '1 person got no card'
                : `${result.problems.length.toLocaleString()} people got no card`}
            </h2>
            <Button variant="ghost" size="icon-sm" aria-label="Close" onClick={() => setResult(null)}>
              <X />
            </Button>
          </div>
          <ul className="divide-y">
            {result.problems.map(({ personId, fullName, identifier, message }) => (
              <li key={personId} className="flex flex-wrap gap-x-3 py-2">
                <span className="font-medium">{fullName}</span>
                <Code>{identifier}</Code>
                <span className="text-muted-foreground">{message}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <DataTable
        tableId="request-cards"
        label={type.pluralName}
        columns={columns}
        getRowId={(person) => person.id}
        data={people.data}
        error={people.error}
        isFetching={people.isFetching}
        onRetry={() => void people.refetch()}
        params={params}
        onParamsChange={setParams}
        empty={
          params.everyone
            ? { title: 'Nobody matches', description: 'Try another search or clear the filters.' }
            : { title: 'Everyone has this card', description: 'Or nobody matches the filters.' }
        }
        toolbar={
          <>
            <SearchBox
              label={`Search ${type.pluralName.toLowerCase()}`}
              value={params.q}
              onChange={(q) => setParams({ q })}
            />
            {(['departmentId', 'programId', 'sessionId'] as const).map((field) => (
              <LookupFilter
                key={field}
                field={field}
                value={params[field]}
                onChange={(value) => setParams({ [field]: value })}
              />
            ))}
            <CheckRow
              label="Also people who have this card"
              checked={!!params.everyone}
              onChange={(everyone) => setParams({ everyone: everyone ? '1' : '' })}
            />
          </>
        }
        selection={{
          ids: selected,
          onChange: setSelected,
          actions:
            selected.size > MAX_PEOPLE ? (
              <span className="text-xs">Choose at most {MAX_PEOPLE} at a time.</span>
            ) : (
              <Button size="sm" disabled={!cardType || request.isPending} onClick={submit}>
                {request.isPending
                  ? 'Requesting…'
                  : `Request ${selected.size === 1 ? '1 card' : `${selected.size.toLocaleString()} cards`}`}
              </Button>
            ),
        }}
      />
    </div>
  );
}

function Choice({ label, id, children }: { label: string; id: string; children: React.ReactNode }) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {children}
    </Field>
  );
}

const LOOKUP_FILTERS: Record<'departmentId' | 'programId' | 'sessionId', { path: LookupPath; label: string }> = {
  departmentId: { path: 'departments', label: 'Any department' },
  programId: { path: 'programs', label: 'Any program' },
  sessionId: { path: 'academic-sessions', label: 'Any session' },
};

type LookupFilterProps = {
  field: keyof typeof LOOKUP_FILTERS;
  value: string | undefined;
  onChange: (value: string) => void;
};

function LookupFilter({ field, value, onChange }: LookupFilterProps) {
  const { path, label } = LOOKUP_FILTERS[field];
  const { data } = useLookupOptions(path);
  return (
    <FilterSelect
      label={label}
      value={value}
      options={(data ?? []).map(({ id, name }) => ({ value: id, label: name }))}
      onChange={onChange}
    />
  );
}
