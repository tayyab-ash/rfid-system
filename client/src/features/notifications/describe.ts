import type { Notification } from './api';

type Description = { title: string; text: string; path: string };

/** "Ada Lovelace" or "Ada Lovelace and 3 more" */
const who = ({ subject, count }: Notification) => (count > 1 ? `${subject} and ${count - 1} more` : subject);

/** Turns a notification into a sentence and the page to open. */
export function describe(notification: Notification): Description {
  const { kind, subject, detail, count, entityId } = notification;
  const isOne = count === 1;
  switch (kind) {
    case 'IMPORT_DONE':
      return { title: 'Import finished', text: `${subject}: ${detail}`, path: `/imports/${entityId}` };
    case 'IMPORT_FAILED':
      return { title: 'Import stopped with an error', text: subject, path: `/imports/${entityId}` };
    case 'CARD_READY':
      return {
        title: isOne ? 'Card ready for delivery' : 'Cards ready for delivery',
        text: who(notification),
        path: isOne ? `/cards/${entityId}` : '/cards?status=ASSIGNED',
      };
    case 'REPRINT_PAID':
      return {
        title: isOne ? 'Reprint paid' : 'Reprints paid',
        text: who(notification),
        path: isOne ? `/cards/${entityId}` : '/cards?kind=reprint',
      };
    case 'URGENT_CARD':
      return {
        title: isOne ? 'Urgent card to print' : 'Urgent cards to print',
        text: who(notification),
        path: '/print-queue',
      };
    case 'CARD_REFUSED':
      return {
        title: isOne ? 'Refused at the gate' : `Refused at the gate ${count} times`,
        text: `${subject}. ${detail}`,
        path: `/scans?personId=${entityId}`,
      };
    case 'BLOCKED_LEFT':
      return {
        title: isOne ? 'A blocked person left' : `A blocked person left ${count} times`,
        text: `${subject}. ${detail}`,
        path: `/scans?personId=${entityId}`,
      };
    case 'PHOTO_SUBMITTED':
      return {
        title: isOne ? 'Photo to approve' : 'Photos to approve',
        text: who(notification),
        path: '/photo-approvals',
      };
  }
}
