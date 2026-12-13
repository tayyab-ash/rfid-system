import { toLocalDateTime } from '../../common/dates';
import type { Column } from '../../common/export/export.service';
import type {
  CardDto,
  CardStatusName,
  ReprintCauseName,
  VoucherStatusName,
} from './dto/card.dto';
import type { VoucherDto } from './dto/voucher.dto';

// The same words as on screen

const STATUSES: Record<CardStatusName, string> = {
  PENDING: 'To be printed',
  PRINTED: 'Needs RFID',
  ASSIGNED: 'Ready for delivery',
  DELIVERED: 'Delivered',
  LOST: 'Lost',
  CANCELLED: 'Cancelled',
};
const CAUSES: Record<ReprintCauseName, string> = {
  LOST: 'Lost',
  DAMAGED: 'Damaged',
  EXPIRED: 'Expired',
  INSTITUTION: 'Our own mistake',
};
const PAYMENTS: Record<VoucherStatusName, string> = {
  PENDING: 'Not paid',
  PAID: 'Paid',
  CANCELLED: 'Cancelled',
};

export const CARD_COLUMNS: Column<CardDto>[] = [
  { title: 'Name', value: ({ person }) => person.fullName },
  { title: 'ID', value: ({ person }) => person.identifier },
  { title: 'Department', value: ({ person }) => person.departmentName },
  { title: 'Card', value: ({ cardType }) => cardType.name },
  { title: 'Status', value: ({ status }) => STATUSES[status] },
  { title: 'Priority', value: ({ priority }) => priority.toLowerCase() },
  {
    title: 'Reprint because',
    value: ({ reprintCause }) => reprintCause && CAUSES[reprintCause],
  },
  { title: 'Card number', value: ({ cardNumber }) => cardNumber },
  { title: 'RFID number', value: ({ rfidNumber }) => rfidNumber },
  { title: 'Valid till', value: ({ validTill }) => validTill },
  { title: 'Requested', value: ({ createdAt }) => toLocalDateTime(createdAt) },
  { title: 'Requested by', value: ({ requestedByName }) => requestedByName },
  { title: 'Printed', value: ({ printedAt }) => toLocalDateTime(printedAt) },
  {
    title: 'RFID assigned',
    value: ({ assignedAt }) => toLocalDateTime(assignedAt),
  },
  {
    title: 'Delivered',
    value: ({ deliveredAt }) => toLocalDateTime(deliveredAt),
  },
  {
    title: 'Lost or cancelled',
    value: ({ closedAt }) => toLocalDateTime(closedAt),
  },
  { title: 'Voucher', value: ({ voucher }) => voucher?.number ?? null },
  { title: 'Fee', value: ({ voucher }) => voucher?.amount ?? null },
  {
    title: 'Payment',
    value: ({ voucher }) => voucher && PAYMENTS[voucher.status],
  },
  { title: 'Notes', value: ({ notes }) => notes },
];

export const VOUCHER_COLUMNS: Column<VoucherDto>[] = [
  { title: 'Voucher', value: ({ number }) => number },
  { title: 'Name', value: ({ person }) => person.fullName },
  { title: 'ID', value: ({ person }) => person.identifier },
  { title: 'Department', value: ({ person }) => person.departmentName },
  { title: 'Card', value: ({ cardType }) => cardType.name },
  { title: 'Currency', value: ({ currency }) => currency },
  { title: 'Amount', value: ({ amount }) => amount },
  { title: 'Status', value: ({ status }) => PAYMENTS[status] },
  { title: 'Requested', value: ({ createdAt }) => toLocalDateTime(createdAt) },
  { title: 'Paid', value: ({ paidAt }) => toLocalDateTime(paidAt) },
  { title: 'Received by', value: ({ receivedByName }) => receivedByName },
  { title: 'Slip or receipt', value: ({ reference }) => reference },
];
