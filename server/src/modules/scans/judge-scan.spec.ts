import type { ScanResultName } from './dto/scan.dto';
import { judgeScan, ScannedCard } from './judge-scan';

const TODAY = '2026-06-30';
const STRICT = { allowExpired: false, allowUndelivered: false };
const card = (
  status: ScannedCard['status'],
  person: Partial<ScannedCard['person']> = {},
): ScannedCard => ({
  status,
  person: { status: 'ACTIVE', validTill: null, ...person },
});

describe('judgeScan', () => {
  it.each<[string, ScannedCard | null, ScanResultName]>([
    ['a delivered card', card('DELIVERED'), 'VALID'],
    ['no card', null, 'UNKNOWN'],
    ['a lost card', card('LOST'), 'LOST'],
    ['a cancelled card', card('CANCELLED'), 'CANCELLED'],
    ['a card still at the desk', card('ASSIGNED'), 'NOT_DELIVERED'],
    ['a blocked person', card('DELIVERED', { status: 'BLOCKED' }), 'BLOCKED'],
    [
      'the last valid day',
      card('DELIVERED', { validTill: '2026-06-30' }),
      'VALID',
    ],
    [
      'the day after it',
      card('DELIVERED', { validTill: '2026-06-29' }),
      'EXPIRED',
    ],
    [
      'a lost card of a blocked person',
      card('LOST', { status: 'BLOCKED' }),
      'LOST',
    ],
  ])('judges %s', (_name, scanned, expected) => {
    expect(judgeScan(scanned, STRICT, TODAY)).toBe(expected);
  });

  it('follows the rules of the organization', () => {
    const expired = card('DELIVERED', { validTill: '2020-01-01' });
    const atDesk = card('ASSIGNED');
    expect(judgeScan(expired, { ...STRICT, allowExpired: true }, TODAY)).toBe(
      'VALID',
    );
    expect(
      judgeScan(atDesk, { ...STRICT, allowUndelivered: true }, TODAY),
    ).toBe('VALID');
  });

  it('lets everyone out whose card proves who they are', () => {
    const leave = (scanned: ScannedCard | null): ScanResultName =>
      judgeScan(scanned, STRICT, TODAY, 'EXIT');
    expect(leave(card('DELIVERED', { status: 'BLOCKED' }))).toBe('VALID');
    expect(leave(card('DELIVERED', { validTill: '2020-01-01' }))).toBe('VALID');
    expect(leave(card('ASSIGNED'))).toBe('VALID');
    expect(leave(card('LOST'))).toBe('LOST');
    expect(leave(card('CANCELLED'))).toBe('CANCELLED');
    expect(leave(null)).toBe('UNKNOWN');
  });

  it('never lets a blocked person in, whatever the rules', () => {
    const blocked = card('ASSIGNED', { status: 'BLOCKED' });
    const loose = { allowExpired: true, allowUndelivered: true };
    expect(judgeScan(blocked, loose, TODAY)).toBe('BLOCKED');
  });
});
