import { useSearchParams } from 'react-router-dom';
import { Tabs } from '@/components/shared/tabs';
import { AttendanceDay } from './attendance-day';
import { AttendancePeriod } from './attendance-period';

/** Attendance of one day, or added up over a period. */
export function AttendanceReport() {
  const [search] = useSearchParams();
  const isPeriod = search.get('view') === 'period';
  return (
    <div className="space-y-5">
      <Tabs
        label="Attendance"
        tabs={[
          { title: 'One day', to: '?report=attendance', isCurrent: !isPeriod },
          { title: 'Over a period', to: '?report=attendance&view=period', isCurrent: isPeriod },
        ]}
      />
      {isPeriod ? <AttendancePeriod /> : <AttendanceDay />}
    </div>
  );
}
