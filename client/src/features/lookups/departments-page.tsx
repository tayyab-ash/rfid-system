import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Code } from '@/components/shared/code';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { PageHeader } from '@/components/shared/page-header';
import { RowMenu } from '@/components/shared/row-menu';
import { ErrorState, MessageState } from '@/components/shared/states';
import { StatusBadge } from '@/components/shared/status-badge';
import { FilterSelect, SearchBox } from '@/components/shared/table-filters';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { useAllLookups, useDeleteLookup, type LookupItem } from './api';
import { DEPARTMENTS, PROGRAMS } from './config';
import { LookupForm } from './lookup-form';

type Editing =
  | { kind: 'department'; item: LookupItem | null }
  | { kind: 'program'; item: LookupItem | null; department?: LookupItem };

type Group = { department: LookupItem | null; programs: LookupItem[] };

/** Departments, each with the programs that belong to it. */
export function DepartmentsPage() {
  const departments = useAllLookups('departments');
  const programs = useAllLookups('programs');
  const [q, setQ] = useState('');
  const [isActive, setActive] = useState('');
  const [editing, setEditing] = useState<Editing | null>(null);
  const [deleting, setDeleting] = useState<{ kind: 'department' | 'program'; item: LookupItem } | null>(null);
  const removeDepartment = useDeleteLookup('departments');
  const removeProgram = useDeleteLookup('programs');
  const remove = deleting?.kind === 'program' ? removeProgram : removeDepartment;

  const error = departments.error ?? programs.error;
  const groups = departments.data && programs.data && toGroups(departments.data, programs.data, q, isActive);

  return (
    <>
      <PageHeader
        title="Departments and programs"
        description="Each program belongs to one department, so people get a program of their own department."
        actions={
          <Button onClick={() => setEditing({ kind: 'department', item: null })}>
            <Plus /> Add department
          </Button>
        }
      />
      <div className="mb-4 flex flex-wrap gap-2">
        <SearchBox label="Search departments and programs" value={q} onChange={setQ} />
        <FilterSelect
          label="Active and inactive"
          value={isActive}
          options={[
            { value: 'true', label: 'Active' },
            { value: 'false', label: 'Inactive' },
          ]}
          onChange={setActive}
        />
      </div>

      {error ? (
        <div className="panel">
          <ErrorState error={error} onRetry={() => void Promise.all([departments.refetch(), programs.refetch()])} />
        </div>
      ) : !groups ? (
        <div className="space-y-4" role="status" aria-label="Loading">
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-36 w-full" />
        </div>
      ) : groups.length === 0 ? (
        <div className="panel">
          {q || isActive ? (
            <MessageState title="Nothing matches" description="Try another search or clear the filter." />
          ) : (
            <MessageState title="No departments yet" description="Add a department, then its programs." />
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {groups.map(({ department, programs: list }) => (
            <DepartmentCard
              key={department?.id ?? 'none'}
              department={department}
              programs={list}
              onEdit={(kind, item) => setEditing({ kind, item })}
              onDelete={(kind, item) => setDeleting({ kind, item })}
              onAddProgram={() => department && setEditing({ kind: 'program', item: null, department })}
            />
          ))}
        </div>
      )}

      {editing && (
        <LookupForm
          config={editing.kind === 'program' ? PROGRAMS : DEPARTMENTS}
          item={editing.item}
          department={editing.kind === 'program' ? editing.department : undefined}
          onClose={() => setEditing(null)}
        />
      )}
      <ConfirmDialog
        open={!!deleting}
        title={`Delete ${deleting?.item.name}?`}
        description={
          deleting?.kind === 'department'
            ? 'Only a department without programs or people can be deleted. To keep existing records as they are, make it inactive instead.'
            : 'This cannot be undone. To keep existing records as they are, make it inactive instead.'
        }
        confirmLabel={deleting?.kind === 'program' ? 'Delete program' : 'Delete department'}
        isPending={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.item, { onSettled: () => setDeleting(null) })}
        onClose={() => setDeleting(null)}
      />
    </>
  );
}

type DepartmentCardProps = {
  /** Null for the programs that have no department yet. */
  department: LookupItem | null;
  programs: LookupItem[];
  onEdit: (kind: 'department' | 'program', item: LookupItem) => void;
  onDelete: (kind: 'department' | 'program', item: LookupItem) => void;
  onAddProgram: () => void;
};

function DepartmentCard({ department, programs, onEdit, onDelete, onAddProgram }: DepartmentCardProps) {
  const title = department?.name ?? 'Programs without a department';
  return (
    <section aria-label={title} className="panel">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b px-5 py-4">
        <h2 className="text-lg font-semibold">{title}</h2>
        {department && <Code>{department.code}</Code>}
        {department && !department.isActive && <StatusBadge tone="neutral">Inactive</StatusBadge>}
        <div className="ms-auto flex items-center gap-1">
          {department ? (
            <>
              <Button variant="outline" size="sm" onClick={onAddProgram}>
                <Plus /> Add program
              </Button>
              <RowMenu label={`Actions for ${department.name}`}>
                <DropdownMenuItem onClick={() => onEdit('department', department)}>Edit department</DropdownMenuItem>
                <DropdownMenuItem variant="destructive" onClick={() => onDelete('department', department)}>
                  Delete department
                </DropdownMenuItem>
              </RowMenu>
            </>
          ) : (
            <p className="text-muted-foreground text-xs">Edit each one to choose its department.</p>
          )}
        </div>
      </header>
      {programs.length === 0 ? (
        <p className="text-muted-foreground px-5 py-4 text-sm">No programs yet.</p>
      ) : (
        <ul className="divide-y">
          {programs.map((program) => (
            <li key={program.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-2.5">
              <span className="font-medium">{program.name}</span>
              <Code>{program.code}</Code>
              {program.levelName && <Badge variant="secondary">{program.levelName}</Badge>}
              {!program.isActive && <StatusBadge tone="neutral">Inactive</StatusBadge>}
              <div className="ms-auto">
                <RowMenu label={`Actions for ${program.name}`}>
                  <DropdownMenuItem onClick={() => onEdit('program', program)}>Edit program</DropdownMenuItem>
                  <DropdownMenuItem variant="destructive" onClick={() => onDelete('program', program)}>
                    Delete program
                  </DropdownMenuItem>
                </RowMenu>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * Programs under their departments, by name. A department that matches the
 * search shows all its programs; otherwise only matching programs show.
 */
function toGroups(departments: LookupItem[], programs: LookupItem[], q: string, isActive: string): Group[] {
  const text = q.trim().toLowerCase();
  const matches = (item: LookupItem) =>
    !text || item.name.toLowerCase().includes(text) || !!item.code?.toLowerCase().includes(text);
  const isShown = (item: LookupItem) => !isActive || String(item.isActive) === isActive;
  const byName = (a: LookupItem, b: LookupItem) => a.name.localeCompare(b.name);

  const groups: Group[] = [...departments].sort(byName).map((department) => ({
    department,
    programs: programs.filter((program) => program.departmentId === department.id).sort(byName),
  }));
  const known = new Set(departments.map(({ id }) => id));
  const homeless = programs.filter((program) => !program.departmentId || !known.has(program.departmentId));
  if (homeless.length > 0) groups.push({ department: null, programs: homeless.sort(byName) });

  return groups.flatMap(({ department, programs: list }) => {
    const shownPrograms = list.filter(isShown);
    if (department && matches(department)) {
      return isShown(department) || shownPrograms.length > 0 ? [{ department, programs: shownPrograms }] : [];
    }
    const found = shownPrograms.filter(matches);
    return found.length > 0 ? [{ department, programs: found }] : [];
  });
}
