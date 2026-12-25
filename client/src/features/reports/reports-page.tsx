import { useSearchParams } from 'react-router-dom';
import { PageHeader } from '@/components/shared/page-header';
import { Tabs } from '@/components/shared/tabs';
import { AttendanceReport } from '@/features/attendance/attendance-report';
import { useCan } from '@/features/auth/current-user';
import { CardReport } from './card-report';
import { GateReport } from './gate-report';
import { MovementReport } from './movement-report';
import { PaymentReport } from './payment-report';

const REPORTS = [
  { key: 'cards', title: 'Cards', permission: 'report.read' },
  { key: 'gate', title: 'Gate', permission: 'report.read' },
  { key: 'movement', title: 'Entry and exit', permission: 'report.read' },
  { key: 'attendance', title: 'Attendance', permission: 'report.read' },
  { key: 'payments', title: 'Payments', permission: 'payment.manage' },
] as const;

/** The report and its filters are kept in the address, so a link shows the same. */
export function ReportsPage() {
  const can = useCan();
  const [search] = useSearchParams();
  const reports = REPORTS.filter(({ permission }) => can(permission));
  const { key: current } = reports.find(({ key }) => key === search.get('report')) ?? reports[0];
  return (
    <>
      <PageHeader
        title="Reports"
        tabs={
          <Tabs
            label="Reports"
            tabs={reports.map(({ key, title }) => ({ title, to: `?report=${key}`, isCurrent: key === current }))}
          />
        }
      />
      {current === 'cards' && <CardReport />}
      {current === 'gate' && <GateReport />}
      {current === 'movement' && <MovementReport />}
      {current === 'attendance' && <AttendanceReport />}
      {current === 'payments' && <PaymentReport />}
    </>
  );
}
