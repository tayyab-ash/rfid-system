/** Where the name of an action alone would not be clear. */
const ACTIONS: Record<string, string> = {
  'attendance_schedule.created': 'Working hours added',
  'attendance_schedule.updated': 'Working hours changed',
  'attendance_schedule.deleted': 'Working hours deleted',
  'auth.signed_in': 'Signed in',
  'auth.signed_out': 'Signed out',
  'auth.sign_in_failed': 'Sign-in failed',
  'auth.session_revoked': 'Signed out a device',
  'auth.refresh_token_reused': 'Stolen session suspected, signed out',
  'auth.password_changed': 'Password changed',
  'auth.password_reset': 'Password reset by email',
  'auth.invite_accepted': 'Invitation accepted',
  'card.paid': 'Reprint paid',
  'card.downloaded': 'Card print file downloaded',
  'card.rfid_assigned': 'RFID number assigned',
  'card.lost': 'Card reported lost',
  'card.corrected': 'Card status corrected',
  'data.exported': 'List saved as a file',
  'person.imported': 'People imported',
  'scan.old_deleted': 'Old scans deleted',
};

/** "person_type.updated" becomes "Person type updated". New actions need no entry here. */
export function actionLabel(action: string): string {
  const words = action
    .replace(/[._]/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase();
  return ACTIONS[action] ?? words.charAt(0).toUpperCase() + words.slice(1);
}

export const ENTITY_OPTIONS = [
  { value: 'person', label: 'People' },
  { value: 'card', label: 'Cards and payments' },
  { value: 'import', label: 'Imports' },
  { value: 'export', label: 'Exports' },
  { value: 'session', label: 'Sign-ins' },
  { value: 'user', label: 'Users' },
  { value: 'role', label: 'Roles' },
  { value: 'setting', label: 'Settings' },
  { value: 'device', label: 'Gate devices' },
  { value: 'scan', label: 'Scan log' },
  { value: 'attendance_schedule', label: 'Working hours' },
  { value: 'holiday', label: 'Holidays' },
  { value: 'person_type', label: 'Person types' },
  { value: 'card_type', label: 'Card types' },
  { value: 'design', label: 'Designs' },
];
