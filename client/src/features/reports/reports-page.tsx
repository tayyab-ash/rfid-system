import { Link, useSearchParams } from 'react-router-dom';
import { PageHeader } from '@/components/shared/page-header';
import { useCan } from '@/features/auth/current-user';
import { cn } from '@/lib/utils';
import { CardReport } from './card-report';
import { GateReport } from './gate-report';
import { PaymentReport } from './payment-report';

const REPORTS = [
  { key: 'cards', title: 'Cards', permission: 'report.read' },
  { key: 'gate', title: 'Gate', permission: 'report.read' },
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
      <PageHeader title="Reports" />
      <nav aria-label="Reports" className="mb-5 flex gap-1 border-b">
        {reports.map(({ key, title }) => (
          <Link
            key={key}
            to={`?report=${key}`}
            aria-current={key === current ? 'page' : undefined}
            className={cn(
              'focus-visible:ring-ring -mb-px border-b-2 px-3 py-2 text-sm outline-none focus-visible:ring-2',
              key === current
                ? 'border-primary font-medium'
                : 'text-muted-foreground hover:text-foreground border-transparent',
            )}
          >
            {title}
          </Link>
        ))}
      </nav>
      {current === 'cards' && <CardReport />}
      {current === 'gate' && <GateReport />}
      {current === 'payments' && <PaymentReport />}
    </>
  );
}
