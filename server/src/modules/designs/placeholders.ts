/**
 * What a design can show, written as {{fullName}} in text or attributes. An
 * element with data-if="name" is only printed when that value is not empty,
 * and with data-unless="name" only when it is.
 */
export const PLACEHOLDER_GROUPS = [
  {
    title: 'Person',
    kinds: ['CARD', 'VOUCHER'],
    items: [
      { name: 'fullName', label: 'Full name', sample: 'Ayesha Khan' },
      { name: 'initials', label: 'Initials', sample: 'AK' },
      { name: 'identifier', label: 'ID number', sample: 'F25-BSCS-0001' },
      { name: 'nationalId', label: 'National ID', sample: '35202-1234567-1' },
      { name: 'guardianName', label: 'Guardian', sample: 'Imran Khan' },
      { name: 'designation', label: 'Designation', sample: 'Lecturer' },
      { name: 'department', label: 'Department', sample: 'Dept. of Computing' },
      { name: 'departmentCode', label: 'Department code', sample: 'DCI' },
      {
        name: 'program',
        label: 'Program',
        sample: 'Bachelor of Science in Computer Science',
      },
      { name: 'programCode', label: 'Program code', sample: 'BSCS' },
      { name: 'session', label: 'Session', sample: '2025-2029' },
      { name: 'email', label: 'Email', sample: 'ayesha@example.com' },
      { name: 'phone', label: 'Phone', sample: '03001234567' },
      { name: 'address', label: 'Address', sample: '12 College Road' },
      { name: 'dateOfBirth', label: 'Date of birth', sample: '15/03/2005' },
      { name: 'issueDate', label: 'Issue date', sample: '01/09/2025' },
      { name: 'validTill', label: 'Valid till', sample: '30/06/2029' },
    ],
  },
  {
    title: 'Card',
    kinds: ['CARD', 'VOUCHER'],
    items: [
      {
        name: 'photo',
        label: 'Photo, as <img src="{{photo}}">',
        sample: '',
      },
      { name: 'card.number', label: 'Card number', sample: '482910375526' },
      { name: 'card.type', label: 'Card type', sample: 'Student ID card' },
      { name: 'card.date', label: 'Date requested', sample: '12/12/2026' },
    ],
  },
  {
    title: 'Organization',
    kinds: ['CARD', 'VOUCHER'],
    items: [
      { name: 'brand.name', label: 'Name', sample: '' },
      {
        name: 'brand.logo',
        label: 'Logo, as <img src="{{brand.logo}}">',
        sample: '',
      },
    ],
  },
  {
    title: 'Payment',
    kinds: ['VOUCHER'],
    items: [
      { name: 'voucher.number', label: 'Number', sample: 'INV-000123' },
      { name: 'voucher.amount', label: 'Amount', sample: '500' },
      { name: 'voucher.currency', label: 'Currency', sample: '' },
      { name: 'voucher.date', label: 'Date', sample: '12/12/2026' },
      { name: 'bank.name', label: 'Bank', sample: '' },
      { name: 'bank.accountTitle', label: 'Account title', sample: '' },
      { name: 'bank.accountNumber', label: 'Account number', sample: '' },
      { name: 'bank.iban', label: 'IBAN', sample: '' },
    ],
  },
] as const;

export type Values = Record<string, string>;

const KNOWN = new Set<string>(
  PLACEHOLDER_GROUPS.flatMap(({ items }) => items.map(({ name }) => name)),
);
const PATTERN = /\{\{\s*([\w.]+)\s*\}\}/g;

/** Custom fields are {{custom.<key>}}. Which exist depends on the person. */
const isKnown = (name: string): boolean =>
  KNOWN.has(name) || /^custom\.\w+$/.test(name);

export function placeholdersIn(html: string): { unknown: string[] } {
  const names = [
    ...html.matchAll(PATTERN),
    ...html.matchAll(/data-(?:if|unless)="([^"]*)"/g),
  ].map(([, name]) => name);
  return { unknown: [...new Set(names)].filter((name) => !isKnown(name)) };
}

export const fillText = (text: string, values: Values): string =>
  text.replace(PATTERN, (_match, name: string) => values[name] ?? '');

/** Made-up values for a preview. */
export const sampleValues = (): Values =>
  Object.fromEntries(
    PLACEHOLDER_GROUPS.flatMap(({ items }) =>
      items.map(({ name, sample }) => [name, sample]),
    ),
  );
