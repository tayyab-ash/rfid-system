import { FilterSelect, SearchBox } from '@/components/shared/table-filters';
import { useLookupOptions } from '@/features/lookups/api';
import { usePermittedTypes } from '@/features/person-types/api';

type Filters = { q?: string; typeId?: string; departmentId?: string };
type AttendanceFiltersProps = { params: Filters; onChange: (changes: Filters) => void };

/** Which people to show. The same for a day and a period. */
export function AttendanceFilters({ params, onChange }: AttendanceFiltersProps) {
  const types = usePermittedTypes('report.read');
  const { data: departments } = useLookupOptions('departments');
  return (
    <>
      <SearchBox label="Search name or ID" value={params.q} onChange={(q) => onChange({ q })} />
      {types.length > 1 && (
        <FilterSelect
          label="All types"
          value={params.typeId}
          options={types.map(({ id, pluralName }) => ({ value: id, label: pluralName }))}
          onChange={(typeId) => onChange({ typeId })}
        />
      )}
      <FilterSelect
        label="Any department"
        value={params.departmentId}
        options={(departments ?? []).map(({ id, name }) => ({ value: id, label: name }))}
        onChange={(departmentId) => onChange({ departmentId })}
      />
    </>
  );
}
