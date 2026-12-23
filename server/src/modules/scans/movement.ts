import type { GateModeName, ScanDirectionName } from './dto/scan.dto';

/** Cards held to a reader for long, or shown twice, count once. */
export const REPEAT_MS = 30_000;

const HOUR_MS = 3_600_000;

/** The last time someone went in or out. */
export type Movement = {
  direction: ScanDirectionName;
  /** Whether it was with this card at this gate, just now. */
  isRepeatable: boolean;
};

/**
 * Whether a scan means going in or out. Null when the gate only checks cards.
 * `isRepeat` means that this scan was already counted.
 */
export function resolveDirection(
  mode: GateModeName,
  isInside: boolean,
  last: Movement | null,
): { direction: ScanDirectionName | null; isRepeat: boolean } {
  if (mode === 'CHECK') return { direction: null, isRepeat: false };
  if (last?.isRepeatable && (mode === 'BOTH' || mode === last.direction)) {
    return { direction: last.direction, isRepeat: true };
  }
  if (mode !== 'BOTH') return { direction: mode, isRepeat: false };
  return { direction: isInside ? 'EXIT' : 'ENTRY', isRepeat: false };
}

/**
 * Whoever came in before this moment is not counted as inside any more: they
 * most likely left without a scan.
 */
export const countsAsInsideFrom = (
  { leaveAfterHours }: { leaveAfterHours?: number | null },
  now = new Date(),
): Date =>
  new Date(leaveAfterHours ? now.getTime() - leaveAfterHours * HOUR_MS : 0);
