import { FilterSelect } from '@/components/shared/table-filters';
import { useCardTypes } from '@/features/card-types/api';
import { useLookupOptions } from '@/features/lookups/api';

type FilterProps = { value: string | undefined; onChange: (value: string) => void };

export function CardTypeFilter(props: FilterProps) {
  const { data } = useCardTypes();
  return (
    <FilterSelect
      {...props}
      label="All card types"
      options={(data ?? []).map(({ id, name }) => ({ value: id, label: name }))}
    />
  );
}

export function DepartmentFilter(props: FilterProps) {
  const { data } = useLookupOptions('departments');
  return (
    <FilterSelect
      {...props}
      label="Any department"
      options={(data ?? []).map(({ id, name }) => ({ value: id, label: name }))}
    />
  );
}
