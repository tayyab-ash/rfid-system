import type { CardType } from '@/features/card-types/api';
import type { Card } from '@/features/cards/api';
import { students } from './people';

export const idCard: CardType = {
  id: 'type-id',
  name: 'Student ID card',
  personTypeId: students.id,
  designId: 'design-1',
  designName: 'Standard',
  reprintFee: 500,
  isActive: true,
};

export const card = (changes: Partial<Card> = {}): Card => ({
  id: 'card-1',
  cardNumber: '111111111111',
  status: 'PENDING',
  priority: 'NORMAL',
  reprintCause: null,
  notes: null,
  rfidNumber: null,
  validTill: '2030-12-31',
  person: {
    id: 'person-1',
    typeId: students.id,
    fullName: 'Ada Lovelace',
    identifier: 'CS-01',
    departmentName: 'Computing',
    photoVersion: null,
  },
  cardType: { id: idCard.id, name: idCard.name },
  requestedByName: 'Grace Hopper',
  voucher: null,
  downloadedAt: null,
  printedAt: null,
  assignedAt: null,
  deliveredAt: null,
  closedAt: null,
  createdAt: '2026-01-01T00:00:00Z',
  ...changes,
});

export const bobsCard = (changes: Partial<Card> = {}): Card =>
  card({
    id: 'card-2',
    cardNumber: '222222222222',
    person: { ...card().person, id: 'person-2', fullName: 'Bob Marley', identifier: 'CS-02' },
    ...changes,
  });

export const voucher = (status: 'PENDING' | 'PAID' = 'PENDING') => ({
  id: 'voucher-1',
  number: 'INV-000001',
  amount: 500,
  currency: 'Rs.',
  status,
});
