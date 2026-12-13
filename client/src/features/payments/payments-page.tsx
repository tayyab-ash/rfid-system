import { useState } from 'react';
import { FileDown } from 'lucide-react';
import { Link } from 'react-router-dom';
import { DataTable, type DataColumn } from '@/components/shared/data-table';
import { ExportMenu } from '@/components/shared/export-menu';
import { PageHeader } from '@/components/shared/page-header';
import { ReasonDialog } from '@/components/shared/reason-dialog';
import { StatusBadge } from '@/components/shared/status-badge';
import { DateFilter, FilterSelect, SearchBox } from '@/components/shared/table-filters';
import { useTableParams } from '@/components/shared/use-table-params';
import { Button } from '@/components/ui/button';
import { useCan } from '@/features/auth/current-user';
import { useDownloadVoucher } from '@/features/cards/api';
import { CardPerson } from '@/features/cards/card-bits';
import { formatMoney } from '@/features/cards/card-labels';
import { SavedViews } from '@/features/views/saved-views';
import { formatDateTime } from '@/lib/format';
import { usePayVoucher, useVouchers, type Voucher } from './api';

const STATUS = {
  PENDING: { label: 'Not paid', tone: 'warning' },
  PAID: { label: 'Paid', tone: 'success' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
} as const;
const STATUS_OPTIONS = Object.entries(STATUS).map(([value, { label }]) => ({ value, label }));

const FILTERS = ['q', 'status', 'paidFrom', 'paidTo'] as const;

export function PaymentsPage() {
  const can = useCan();
  const [params, setParams] = useTableParams({
    sort: 'createdAt',
    order: 'desc',
    filters: FILTERS,
  });
  const vouchers = useVouchers(params);
  const pay = usePayVoucher();
  const download = useDownloadVoucher();
  const [paying, setPaying] = useState<Voucher | null>(null);

  const columns: DataColumn<Voucher>[] = [
    {
      id: 'number',
      header: 'Voucher',
      sortable: true,
      enableHiding: false,
      cell: ({ row }) => <span className="font-medium">{row.original.number}</span>,
    },
    {
      id: 'person',
      header: 'Person',
      cell: ({ row: { original: voucher } }) =>
        can('card.read', voucher.person.typeId) ? (
          <Link to={`/cards/${voucher.cardId}`} className="block underline-offset-4 hover:underline">
            <CardPerson person={voucher.person} />
          </Link>
        ) : (
          <CardPerson person={voucher.person} />
        ),
    },
    { id: 'cardType', header: 'Card', cell: ({ row }) => row.original.cardType.name },
    { id: 'amount', header: 'Amount', cell: ({ row }) => formatMoney(row.original) },
    {
      id: 'status',
      header: 'Status',
      cell: ({ row }) => {
        const { label, tone } = STATUS[row.original.status];
        return <StatusBadge tone={tone}>{label}</StatusBadge>;
      },
    },
    {
      id: 'createdAt',
      header: 'Requested',
      sortable: true,
      cell: ({ row }) => formatDateTime(row.original.createdAt),
    },
    {
      id: 'paidAt',
      header: 'Paid',
      sortable: true,
      cell: ({ row: { original: voucher } }) =>
        voucher.paidAt && (
          <>
            {formatDateTime(voucher.paidAt)}
            <span className="text-muted-foreground block">
              {[voucher.receivedByName, voucher.reference].filter(Boolean).join(', ')}
            </span>
          </>
        ),
    },
    {
      id: 'actions',
      header: () => <span className="sr-only">Actions</span>,
      enableHiding: false,
      cell: ({ row: { original: voucher } }) => (
        <div className="flex justify-end gap-1">
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={`Download ${voucher.number}`}
            disabled={download.isPending}
            onClick={() => download.mutate(voucher.id)}
          >
            <FileDown />
          </Button>
          {voucher.status === 'PENDING' && (
            <Button size="sm" onClick={() => setPaying(voucher)}>
              Record payment
            </Button>
          )}
        </div>
      ),
    },
  ];
  const currency = vouchers.data?.items[0]?.currency;

  return (
    <>
      <PageHeader title="Payments" description="Reprint fees. A card can be printed once its voucher is paid." />
      <DataTable
        tableId="vouchers"
        label="Vouchers"
        columns={columns}
        getRowId={(voucher) => voucher.id}
        getRowAction={(voucher) => (can('card.read', voucher.person.typeId) ? `/cards/${voucher.cardId}` : undefined)}
        data={vouchers.data}
        error={vouchers.error}
        isFetching={vouchers.isFetching}
        onRetry={() => void vouchers.refetch()}
        params={params}
        onParamsChange={setParams}
        empty={
          FILTERS.some((filter) => params[filter])
            ? { title: 'No vouchers match', description: 'Try another search or clear the filter.' }
            : { title: 'No vouchers yet', description: 'They are made when someone requests a reprint with a fee.' }
        }
        tools={
          <>
            <SavedViews table="payments" />
            {can('data.export') && <ExportMenu path="/vouchers" params={params} />}
          </>
        }
        toolbar={
          <>
            <SearchBox label="Search voucher, name or ID" value={params.q} onChange={(q) => setParams({ q })} />
            <FilterSelect
              label="All payments"
              value={params.status}
              options={STATUS_OPTIONS}
              onChange={(status) => setParams({ status })}
            />
            <DateFilter label="Paid from" value={params.paidFrom} onChange={(paidFrom) => setParams({ paidFrom })} />
            <DateFilter label="to" value={params.paidTo} onChange={(paidTo) => setParams({ paidTo })} />
            {currency && (
              <span className="text-muted-foreground text-xs tabular-nums">
                Sum: {formatMoney({ amount: vouchers.data!.totalAmount, currency })}
              </span>
            )}
          </>
        }
      />
      {paying && (
        <ReasonDialog
          title={`Record ${formatMoney(paying)} from ${paying.person.fullName}?`}
          description={`This marks ${paying.number} as paid and sends the card to the print queue. It cannot be undone.`}
          label="Bank slip or receipt number (optional)"
          confirmLabel="Record payment"
          variant="default"
          maxLength={100}
          isPending={pay.isPending}
          onConfirm={(reference) => pay.mutate({ id: paying.id, reference }, { onSettled: () => setPaying(null) })}
          onClose={() => setPaying(null)}
        />
      )}
    </>
  );
}
