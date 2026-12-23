import type { Device, GateCheck, Scan } from '@/features/gate/api';
import { card } from './cards';

export const gateCheck = (changes: Partial<GateCheck> = {}): GateCheck => ({
  result: 'VALID',
  direction: null,
  rfidNumber: 'AAAA',
  person: {
    fullName: 'Ada Lovelace',
    identifier: 'CS-01',
    typeName: 'Student',
    departmentName: 'Computing',
    programName: null,
    designation: null,
    validTill: '2030-12-31',
    photo: null,
  },
  scannedAt: '2026-01-01T08:00:00Z',
  ...changes,
});

export const scan = (changes: Partial<Scan> = {}): Scan => ({
  id: '1',
  result: 'VALID',
  direction: null,
  rfidNumber: 'AAAA',
  cardId: 'card-1',
  person: card().person,
  deviceName: 'Main gate',
  userName: null,
  createdAt: '2026-01-01T08:00:00Z',
  ...changes,
});

export const device = (changes: Partial<Device> = {}): Device => ({
  id: 'device-1',
  name: 'Main gate',
  isActive: true,
  mode: 'CHECK',
  keyHint: 'wxyz',
  lastSeenAt: null,
  createdAt: '2026-01-01T00:00:00Z',
  ...changes,
});
