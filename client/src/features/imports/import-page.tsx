import { useState } from 'react';
import { Download, FileUp } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { DataTable, type DataColumn } from '@/components/shared/data-table';
import { FileButton } from '@/components/shared/file-button';
import { FormAlert } from '@/components/shared/form-alert';
import { PageHeader } from '@/components/shared/page-header';
import { ErrorState } from '@/components/shared/states';
import { StatusBadge } from '@/components/shared/status-badge';
import { FilterSelect } from '@/components/shared/table-filters';
import { useTableParams } from '@/components/shared/use-table-params';
import { Button, buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { WithPersonType } from '@/features/people/with-person-type';
import type { PersonType } from '@/features/person-types/api';
import { cn } from '@/lib/utils';
import {
  useDiscardImport,
  useDownloadProblems,
  useDownloadTemplate,
  useImportJob,
  useImportRows,
  useStartImport,
  useUploadImport,
  type ImportJob,
  type ImportRow,
} from './api';

export function ImportPage() {
  return <WithPersonType permission="person.import">{(type) => <Importer key={type.id} type={type} />}</WithPersonType>;
}

/** The import's id is kept in the address, so a reload continues where it was. */
function Importer({ type }: { type: PersonType }) {
  const [search, setSearch] = useSearchParams();
  const jobId = search.get('import');
  return (
    <>
      <PageHeader
        title={`Import ${type.pluralName.toLowerCase()}`}
        description="You check the result before anything is saved."
      />
      {jobId ? (
        <ImportLoader id={jobId} type={type} onRestart={() => setSearch({})} />
      ) : (
        <UploadStep type={type} onUploaded={(job) => setSearch({ import: job.id })} />
      )}
    </>
  );
}

function UploadStep({ type, onUploaded }: { type: PersonType; onUploaded: (job: ImportJob) => void }) {
  const [percent, setPercent] = useState(0);
  const [isDragging, setDragging] = useState(false);
  const upload = useUploadImport(type.id, setPercent);
  const template = useDownloadTemplate();
  const send = (file: File) => {
    setPercent(0);
    upload.mutate(file, { onSuccess: onUploaded });
  };

  return (
    <div className="max-w-2xl space-y-4">
      <FormAlert error={upload.error} />
      <div
        className={cn(
          'bg-card flex flex-col items-center gap-3 rounded-lg border border-dashed px-6 py-12 text-center',
          isDragging && 'border-primary bg-accent',
        )}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          const file = event.dataTransfer.files[0];
          if (file && !upload.isPending) send(file);
        }}
      >
        <FileUp className="text-muted-foreground size-8" />
        {upload.isPending ? (
          <p role="status" className="text-sm tabular-nums">
            {percent < 100 ? `Uploading, ${percent}%` : 'Checking every row…'}
          </p>
        ) : (
          <>
            <p className="text-sm">Drop a file here, or choose one from your computer.</p>
            <FileButton accept=".xlsx,.csv,.zip" onFile={send}>
              Choose file
            </FileButton>
          </>
        )}
      </div>
      <div className="text-muted-foreground space-y-2 text-xs">
        <p>Use an Excel (.xlsx) or CSV file with one person per row and the column names in the first row.</p>
        <p>
          To add photos, put the file and the photos together in a ZIP. Name each photo after the person’s{' '}
          {type.fields.find(({ field }) => field === 'identifier')?.label}.
        </p>
      </div>
      <Button variant="outline" disabled={template.isPending} onClick={() => template.mutate(type.id)}>
        <Download /> Download template
      </Button>
    </div>
  );
}

type JobProps = { type: PersonType; onRestart: () => void };

function ImportLoader({ id, ...props }: JobProps & { id: string }) {
  const job = useImportJob(id);
  if (job.data) return <ImportResult job={job.data} {...props} />;
  if (job.isError) {
    return (
      <>
        <ErrorState error={job.error} onRetry={() => void job.refetch()} />
        <div className="text-center">
          <Button variant="link" onClick={props.onRestart}>
            Start a new import
          </Button>
        </div>
      </>
    );
  }
  return <Skeleton className="h-64" />;
}

const ROW_STATES = {
  ready: { label: 'Ready', tone: 'success' },
  invalid: { label: 'Needs fixing', tone: 'danger' },
  imported: { label: 'Saved', tone: 'success' },
  skipped: { label: 'Skipped', tone: 'warning' },
} as const;
const ROW_STATE_OPTIONS = Object.entries(ROW_STATES).map(([value, { label }]) => ({ value, label }));

const COLUMNS: DataColumn<ImportRow>[] = [
  { id: 'rowNumber', header: 'Row', cell: ({ row }) => row.original.rowNumber },
  { id: 'identifier', header: 'ID', cell: ({ row }) => row.original.identifier },
  { id: 'fullName', header: 'Name', cell: ({ row }) => row.original.fullName },
  { id: 'photo', header: 'Photo', cell: ({ row }) => (row.original.hasPhoto ? 'Yes' : '') },
  {
    id: 'state',
    header: 'Result',
    cell: ({ row }) => {
      const { label, tone } = ROW_STATES[row.original.state];
      return <StatusBadge tone={tone}>{label}</StatusBadge>;
    },
  },
  {
    id: 'problems',
    header: 'Problem',
    cell: ({ row }) => <span className="block max-w-md whitespace-normal">{row.original.problems.join('. ')}</span>,
  },
];

const people = (count: number) => (count === 1 ? '1 person' : `${count.toLocaleString()} people`);

function ImportResult({ job, type, onRestart }: JobProps & { job: ImportJob }) {
  const [params, setParams] = useTableParams({ sort: 'rowNumber', order: 'asc', filters: ['state'] as const });
  const rows = useImportRows(job, params);
  const start = useStartImport();
  const discard = useDiscardImport();
  const problems = useDownloadProblems();
  const { ready, invalid, imported, skipped, photos } = job.counts;
  const notSaved = invalid + skipped;
  const total = ready + imported + notSaved;

  return (
    <div className="space-y-4">
      <section aria-label="Summary" className="bg-card rounded-lg border p-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 aria-live="polite" className="text-base font-semibold tabular-nums">
              {job.status === 'preview' && `${people(ready)} ready to import`}
              {job.status === 'running' &&
                `Saving ${imported.toLocaleString()} of ${(ready + imported).toLocaleString()}…`}
              {job.status === 'done' && `${people(imported)} imported`}
              {job.status === 'failed' && 'The import stopped because of an error'}
            </h2>
            <p className="text-muted-foreground mt-0.5 text-xs tabular-nums">
              {job.fileName}: {total.toLocaleString()} rows, {notSaved.toLocaleString()} with problems,{' '}
              {photos.toLocaleString()} photos
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {notSaved > 0 && job.status !== 'running' && (
              <Button variant="outline" disabled={problems.isPending} onClick={() => problems.mutate(job.id)}>
                <Download /> Rows with problems
              </Button>
            )}
            {job.status === 'preview' && (
              <>
                <Button
                  variant="outline"
                  disabled={discard.isPending}
                  onClick={() => discard.mutate(job.id, { onSuccess: onRestart })}
                >
                  Cancel
                </Button>
                <Button disabled={ready === 0 || start.isPending} onClick={() => start.mutate(job.id)}>
                  Import {people(ready)}
                </Button>
              </>
            )}
            {(job.status === 'done' || job.status === 'failed') && (
              <>
                <Button variant="outline" onClick={onRestart}>
                  Import another file
                </Button>
                <Link to={`/people/${type.key}`} className={buttonVariants()}>
                  Go to {type.pluralName.toLowerCase()}
                </Link>
              </>
            )}
          </div>
        </div>
        {job.status === 'running' && (
          <progress
            aria-label="Progress"
            className="accent-primary mt-3 h-2 w-full"
            value={imported}
            max={ready + imported}
          />
        )}
        {job.ignoredColumns.length > 0 && (
          <p className="text-warning mt-3 text-xs">
            These columns match no field and are left out: {job.ignoredColumns.join(', ')}.
          </p>
        )}
      </section>
      <DataTable
        tableId="import-rows"
        label="Rows"
        columns={COLUMNS}
        getRowId={(row) => String(row.rowNumber)}
        data={rows.data}
        error={rows.error}
        isFetching={rows.isFetching}
        onRetry={() => void rows.refetch()}
        params={params}
        onParamsChange={setParams}
        empty={{ title: 'No rows like this' }}
        toolbar={
          <FilterSelect
            label="All rows"
            value={params.state}
            options={ROW_STATE_OPTIONS}
            onChange={(state) => setParams({ state })}
          />
        }
      />
    </div>
  );
}
