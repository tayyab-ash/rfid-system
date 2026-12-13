import { Link } from 'react-router-dom';
import type { DataColumn } from '@/components/shared/data-table';
import { formatDateTime } from '@/lib/format';
import type { Card } from './api';
import { CardPerson, CardStatus, PriorityMark } from './card-bits';

type ColumnName =
  | 'person'
  | 'cardType'
  | 'status'
  | 'department'
  | 'priority'
  | 'cardNumber'
  | 'rfidNumber'
  | 'createdAt';

const COLUMNS: Record<ColumnName, DataColumn<Card>> = {
  person: {
    id: 'person',
    header: 'Person',
    enableHiding: false,
    cell: ({ row }) => (
      <Link to={`/cards/${row.original.id}`} className="block underline-offset-4 hover:underline">
        <CardPerson person={row.original.person} />
      </Link>
    ),
  },
  cardType: {
    id: 'cardType',
    header: 'Card',
    cell: ({ row: { original: card } }) => (
      <>
        {card.cardType.name}
        {card.reprintCause && <span className="text-muted-foreground block">Reprint</span>}
      </>
    ),
  },
  status: { id: 'status', header: 'Status', cell: ({ row }) => <CardStatus card={row.original} /> },
  department: { id: 'department', header: 'Department', cell: ({ row }) => row.original.person.departmentName },
  priority: {
    id: 'priority',
    header: 'Priority',
    cell: ({ row }) => <PriorityMark priority={row.original.priority} />,
  },
  cardNumber: { id: 'cardNumber', header: 'Card number', cell: ({ row }) => row.original.cardNumber },
  rfidNumber: { id: 'rfidNumber', header: 'RFID number', cell: ({ row }) => row.original.rfidNumber },
  createdAt: {
    id: 'createdAt',
    header: 'Requested',
    sortable: true,
    cell: ({ row }) => formatDateTime(row.original.createdAt),
  },
};

export const cardColumns = (...names: ColumnName[]): DataColumn<Card>[] => names.map((name) => COLUMNS[name]);
