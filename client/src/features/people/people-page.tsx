import { useState } from 'react';
import { FileUp, Plus } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Code } from '@/components/shared/code';
import { DataTable, type DataColumn } from '@/components/shared/data-table';
import { ExportMenu } from '@/components/shared/export-menu';
import { PageHeader } from '@/components/shared/page-header';
import { FilterSelect, SearchBox } from '@/components/shared/table-filters';
import { useTableParams } from '@/components/shared/use-table-params';
import { Button } from '@/components/ui/button';
import { useCan } from '@/features/auth/current-user';
import { useCardTypes } from '@/features/card-types/api';
import { CARD_STATUSES } from '@/features/cards/card-labels';
import { ImportDialog, NEW_IMPORT } from '@/features/imports/import-dialog';
import { useLookupOptions } from '@/features/lookups/api';
import type { PersonType } from '@/features/person-types/api';
import { SavedViews } from '@/features/views/saved-views';
import { usePeople, useSetBlocked, type Person } from './api';
import { BlockDialog } from './block-dialog';
import { displayCustomField, displayField, LOOKUPS, visibleFields, type BuiltInField } from './fields';
import { PersonForm } from './person-form';
import { PersonPhoto } from './person-photo';
import { PersonState } from './person-state';
import { PERSON_STATE_OPTIONS } from './person-states';
import { WithPersonType } from './with-person-type';

const SORTABLE = new Set<BuiltInField>(['identifier', 'validTill']);
/** Shown under the name, too long for a table, or of little use there. All are on the profile. */
const NOT_IN_TABLE = new Set<BuiltInField>(['email', 'address', 'notes', 'guardianName', 'dateOfBirth', 'issueDate']);
const FILTERS = ['q', 'state', 'card', 'cardTypeId', 'departmentId', 'programId', 'sessionId'] as const;
const CARD_OPTIONS = [
  { value: 'none', label: 'No card requested' },
  ...(['PENDING', 'PRINTED', 'ASSIGNED', 'DELIVERED', 'LOST'] as const).map((status) => ({
    value: status,
    label: `Card: ${CARD_STATUSES[status].label.toLowerCase()}`,
  })),
];
const NOBODY: ReadonlySet<string> = new Set();

export function PeoplePage() {
  return (
    <WithPersonType permission="person.read">
      {/* The key gives each person type its own selection and form */}
      {(type) => <PeopleOfType key={type.id} type={type} />}
    </WithPersonType>
  );
}

function PeopleOfType({ type }: { type: PersonType }) {
  const can = useCan();
  const navigate = useNavigate();
  const [params, setParams] = useTableParams({ sort: 'createdAt', order: 'desc', filters: FILTERS });
  // In the address, so a reload or a notification opens the same import
  const [search, setSearch] = useSearchParams();
  const importId = search.get('import');
  const setImport = (id: string | null) =>
    setSearch((current) => {
      const next = new URLSearchParams(current);
      if (id) next.set('import', id);
      else next.delete('import');
      return next;
    });
  const people = usePeople(type.id, params);
  const { data: cardTypes } = useCardTypes();
  const setBlocked = useSetBlocked();
  const [isAdding, setAdding] = useState(false);
  const [isBlocking, setBlocking] = useState(false);
  const [selected, setSelected] = useState(NOBODY);
  const fields = visibleFields(type);
  const plural = type.pluralName.toLowerCase();
  const canManage = can('person.manage', type.id);

  const columns: DataColumn<Person>[] = [
    {
      id: 'fullName',
      header: 'Name',
      sortable: true,
      enableHiding: false,
      isRowHeader: true,
      cell: ({ row: { original: person } }) => (
        <Link to={`/people/${type.key}/${person.id}`} className="group flex items-center gap-3">
          <PersonPhoto person={person} className="size-8 text-[0.75rem]" />
          <span>
            <span className="block font-medium underline-offset-4 group-hover:underline">{person.fullName}</span>
            {person.email && <span className="text-muted-foreground block text-xs">{person.email}</span>}
          </span>
        </Link>
      ),
    },
    // Before the other fields, so it is visible without scrolling
    { id: 'state', header: 'Status', cell: ({ row }) => <PersonState state={row.original.state} /> },
    ...fields
      .filter(({ field }) => !NOT_IN_TABLE.has(field))
      .map(
        ({ field, label }): DataColumn<Person> => ({
          id: field,
          header: label,
          sortable: SORTABLE.has(field),
          cell: ({ row }) =>
            field === 'identifier' ? (
              <Code>{row.original.identifier}</Code>
            ) : (
              <Truncated text={displayField(row.original, field)} />
            ),
        }),
      ),
    ...type.customFields.map(
      (custom): DataColumn<Person> => ({
        id: `custom-${custom.key}`,
        header: custom.label,
        cell: ({ row }) => <Truncated text={displayCustomField(row.original, custom)} />,
      }),
    ),
  ];

  return (
    <>
      <PageHeader
        title={type.pluralName}
        actions={
          <>
            {can('person.import', type.id) && (
              <Button variant="outline" onClick={() => setImport(NEW_IMPORT)}>
                <FileUp /> Import
              </Button>
            )}
            {canManage && (
              <Button onClick={() => setAdding(true)}>
                <Plus /> Add {type.name.toLowerCase()}
              </Button>
            )}
          </>
        }
      />
      <DataTable
        tableId={`people-${type.key}`}
        label={type.pluralName}
        columns={columns}
        getRowId={(person) => person.id}
        getRowAction={(person) => `/people/${type.key}/${person.id}`}
        data={people.data}
        error={people.error}
        isFetching={people.isFetching}
        onRetry={() => void people.refetch()}
        params={params}
        onParamsChange={setParams}
        empty={
          FILTERS.some((filter) => params[filter])
            ? { title: `No ${plural} match`, description: 'Try another search or clear the filters.' }
            : { title: `No ${plural} yet`, description: 'Add them one by one, or import a file.' }
        }
        tools={
          <>
            <SavedViews table={`people-${type.key}`} />
            {can('data.export', type.id) && <ExportMenu path="/people" params={{ ...params, typeId: type.id }} />}
          </>
        }
        toolbar={
          <>
            <SearchBox label={`Search ${plural}`} value={params.q} onChange={(q) => setParams({ q })} />
            <FilterSelect
              label="All statuses"
              value={params.state}
              options={PERSON_STATE_OPTIONS}
              onChange={(state) => setParams({ state })}
            />
            {can('card.read', type.id) && (
              <FilterSelect
                label="With or without card"
                value={params.card}
                options={CARD_OPTIONS}
                // The card type only says which cards are meant
                onChange={(card) => setParams(card ? { card } : { card, cardTypeId: '' })}
              />
            )}
            {params.card && (
              <FilterSelect
                label="Any card type"
                value={params.cardTypeId}
                options={(cardTypes ?? [])
                  .filter(({ personTypeId }) => personTypeId === type.id)
                  .map(({ id, name }) => ({ value: id, label: name }))}
                onChange={(cardTypeId) => setParams({ cardTypeId })}
              />
            )}
            {fields.map(({ field, label }) =>
              field === 'departmentId' || field === 'programId' || field === 'sessionId' ? (
                <LookupFilter
                  key={field}
                  field={field}
                  label={label}
                  value={params[field]}
                  onChange={(value) => setParams({ [field]: value })}
                />
              ) : null,
            )}
          </>
        }
        selection={
          can('person.block', type.id)
            ? {
                ids: selected,
                onChange: setSelected,
                actions: (
                  <>
                    <Button variant="outline" size="sm" onClick={() => setBlocking(true)}>
                      Block
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={setBlocked.isPending}
                      onClick={() =>
                        setBlocked.mutate(
                          { ids: [...selected], blocked: false },
                          { onSuccess: () => setSelected(NOBODY) },
                        )
                      }
                    >
                      Unblock
                    </Button>
                  </>
                ),
              }
            : undefined
        }
      />
      {importId && can('person.import', type.id) && (
        <ImportDialog type={type} importId={importId} onChange={setImport} onClose={() => setImport(null)} />
      )}
      {isAdding && (
        <PersonForm
          type={type}
          person={null}
          onClose={() => setAdding(false)}
          // Their page is where a photo is added next
          onSaved={(person) => navigate(`/people/${type.key}/${person.id}`)}
        />
      )}
      {isBlocking && (
        <BlockDialog
          ids={[...selected]}
          title={`Block ${selected.size === 1 ? '1 person' : `${selected.size} people`}?`}
          onClose={() => setBlocking(false)}
          onDone={() => setSelected(NOBODY)}
        />
      )}
    </>
  );
}

type LookupFilterProps = {
  field: 'departmentId' | 'programId' | 'sessionId';
  label: string;
  value: string | undefined;
  onChange: (value: string) => void;
};

function LookupFilter({ field, label, value, onChange }: LookupFilterProps) {
  const { data } = useLookupOptions(LOOKUPS[field]!.path);
  return (
    <FilterSelect
      label={`Any ${label.toLowerCase()}`}
      value={value}
      options={(data ?? []).map((item) => ({ value: item.id, label: item.name }))}
      onChange={onChange}
    />
  );
}

function Truncated({ text }: { text: string | null }) {
  return (
    <span title={text ?? undefined} className="block max-w-56 truncate">
      {text}
    </span>
  );
}
