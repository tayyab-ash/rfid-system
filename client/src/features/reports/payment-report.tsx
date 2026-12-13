import { Link } from 'react-router-dom';
import { ErrorState, MessageState } from '@/components/shared/states';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatMoney } from '@/features/cards/card-labels';
import { formatMonth } from '@/lib/format';
import { usePaymentReport } from './api';

/** "2026-02" to the address of the payments of that month. */
function paymentsOf(month: string): string {
  const [year, number] = month.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, number, 0)).getUTCDate();
  return `/payments?status=PAID&paidFrom=${month}-01&paidTo=${month}-${lastDay}`;
}

export function PaymentReport() {
  const report = usePaymentReport();
  if (report.isPending) return <Skeleton className="h-64" />;
  if (report.isError) return <ErrorState error={report.error} onRetry={() => void report.refetch()} />;
  return (
    <section aria-label="Payments for each month" className="bg-card max-w-2xl rounded-lg border">
      {report.data.length === 0 ? (
        <MessageState title="No payments yet" description="Paid reprints of the last 12 months appear here." />
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="px-3">Month</TableHead>
              <TableHead className="px-3 text-end">Vouchers paid</TableHead>
              <TableHead className="px-3 text-end">Amount</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {report.data.map(({ month, currency, count, amount }) => (
              <TableRow key={`${month} ${currency}`}>
                <TableCell className="px-3">
                  <Link to={paymentsOf(month)} className="font-medium underline-offset-4 hover:underline">
                    {formatMonth(month)}
                  </Link>
                </TableCell>
                <TableCell className="px-3 text-end tabular-nums">{count.toLocaleString()}</TableCell>
                <TableCell className="px-3 text-end tabular-nums">{formatMoney({ amount, currency })}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </section>
  );
}
