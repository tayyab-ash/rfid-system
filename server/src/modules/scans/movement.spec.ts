import type { GateModeName, ScanDirectionName } from './dto/scan.dto';
import { countsAsInsideFrom, Movement, resolveDirection } from './movement';

const just = (direction: ScanDirectionName): Movement => ({
  direction,
  isRepeatable: true,
});
const earlier = (direction: ScanDirectionName): Movement => ({
  direction,
  isRepeatable: false,
});

describe('resolveDirection', () => {
  it.each<
    [
      string,
      GateModeName,
      boolean,
      Movement | null,
      ScanDirectionName | null,
      boolean,
    ]
  >([
    ['a gate that only checks', 'CHECK', true, just('ENTRY'), null, false],
    ['an entry', 'ENTRY', false, null, 'ENTRY', false],
    ['an entry of someone inside', 'ENTRY', true, null, 'ENTRY', false],
    ['an exit', 'EXIT', true, null, 'EXIT', false],
    ['both, from outside', 'BOTH', false, null, 'ENTRY', false],
    ['both, from inside', 'BOTH', true, earlier('ENTRY'), 'EXIT', false],
    ['a second tap going in', 'BOTH', true, just('ENTRY'), 'ENTRY', true],
    ['a second tap going out', 'BOTH', false, just('EXIT'), 'EXIT', true],
    ['a second tap at an entry', 'ENTRY', true, just('ENTRY'), 'ENTRY', true],
    [
      'a gate screen that was just switched to exit',
      'EXIT',
      true,
      just('ENTRY'),
      'EXIT',
      false,
    ],
  ])('understands %s', (_name, mode, isInside, last, direction, isRepeat) => {
    expect(resolveDirection(mode, isInside, last)).toEqual({
      direction,
      isRepeat,
    });
  });
});

describe('countsAsInsideFrom', () => {
  const now = new Date('2026-01-02T08:00:00Z');

  it('goes back by the hours of the rule', () => {
    expect(countsAsInsideFrom({ leaveAfterHours: 24 }, now)).toEqual(
      new Date('2026-01-01T08:00:00Z'),
    );
  });

  it('has no limit when the rule is off', () => {
    expect(countsAsInsideFrom({ leaveAfterHours: null }, now)).toEqual(
      new Date(0),
    );
  });
});
