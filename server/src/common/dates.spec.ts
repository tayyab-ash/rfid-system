import {
  addDays,
  fromDbDate,
  parseDate,
  startOfDay,
  toDbDate,
  today,
  toLocalDateTime,
} from './dates';

describe('dates', () => {
  it.each([
    ['2026-01-31', '2026-01-31'],
    ['2026/1/5', '2026-01-05'],
    ['31/01/2026', '2026-01-31'],
    ['5-1-2026', '2026-01-05'],
    ['31.01.2026', '2026-01-31'],
    [new Date('2026-01-31T00:00:00Z'), '2026-01-31'],
    ['31/02/2026', null],
    ['01/31/2026', null],
    ['2026-13-01', null],
    ['1800-01-01', null],
    ['tomorrow', null],
    ['', null],
  ])('reads %p as %p', (input, expected) => {
    expect(parseDate(input)).toBe(expected);
  });

  it('survives the trip to the database and back', () => {
    expect(fromDbDate(toDbDate('2026-12-31'))).toBe('2026-12-31');
    expect(fromDbDate(null)).toBeNull();
  });

  it("uses the organization's day, not UTC's", () => {
    // 20:30 in London is already 01:30 the next day in Karachi
    expect(today(new Date('2026-06-30T20:30:00Z'))).toBe('2026-07-01');
  });

  it('moves over month ends', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('writes moments on the clock of the organization', () => {
    expect(toLocalDateTime(new Date('2026-01-31T20:05:59Z'))).toBe(
      '2026-02-01 01:05',
    );
    expect(toLocalDateTime(null)).toBe('');
  });

  it('finds when a day starts where the organization is', () => {
    // Tests run as Asia/Karachi, five hours ahead of UTC
    expect(startOfDay('2026-01-31').toISOString()).toBe(
      '2026-01-30T19:00:00.000Z',
    );
    expect(startOfDay('2026-01-31', 1).toISOString()).toBe(
      '2026-01-31T19:00:00.000Z',
    );
  });
});
