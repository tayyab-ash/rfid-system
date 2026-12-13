import type {
  CardStatus,
  PersonStatus,
} from '../../../generated/prisma/client';
import type { GateSettingsDto } from '../settings/dto/gate-settings.dto';
import type { ScanResultName } from './dto/scan.dto';

export type ScannedCard = {
  status: CardStatus;
  person: {
    status: PersonStatus;
    /** The card's last valid day, "YYYY-MM-DD". Kept with the person for older cards. */
    validTill: string | null;
  };
};

/**
 * Decides whether a card opens the gate, and if not, why. When several reasons
 * apply, the one that matters most to a guard comes first.
 */
export function judgeScan(
  card: ScannedCard | null,
  rules: Pick<GateSettingsDto, 'allowExpired' | 'allowUndelivered'>,
  today: string,
): ScanResultName {
  if (!card) return 'UNKNOWN';
  const { status, person } = card;
  if (status === 'LOST' || status === 'CANCELLED') return status;
  if (person.status === 'BLOCKED') return 'BLOCKED';
  // The last valid day still counts as valid
  const isExpired = person.validTill !== null && person.validTill < today;
  if (isExpired && !rules.allowExpired) return 'EXPIRED';
  const isReady =
    status === 'DELIVERED' || (status === 'ASSIGNED' && rules.allowUndelivered);
  return isReady ? 'VALID' : 'NOT_DELIVERED';
}

/** For the displays of gate readers. */
export const SCAN_MESSAGES: Record<ScanResultName, string> = {
  VALID: 'Welcome',
  UNKNOWN: 'Unknown card',
  LOST: 'This card was reported lost',
  CANCELLED: 'This card was cancelled',
  NOT_DELIVERED: 'This card was not handed over yet',
  BLOCKED: 'Access is blocked',
  EXPIRED: 'Access has expired',
};

/** For exported files. The same words as in the scan log. */
export const SCAN_LABELS: Record<ScanResultName, string> = {
  VALID: 'Allowed',
  UNKNOWN: 'Unknown card',
  LOST: 'Card reported lost',
  CANCELLED: 'Card cancelled',
  NOT_DELIVERED: 'Card not handed over yet',
  BLOCKED: 'Person blocked',
  EXPIRED: 'Validity expired',
};
