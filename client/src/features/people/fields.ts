import type { CustomField, FieldSetting, PersonType } from '@/features/person-types/api';
import type { LookupPath } from '@/features/lookups/api';
import { formatDate } from '@/lib/format';
import type { Person } from './api';

export type BuiltInField = FieldSetting['field'];

/** The managed list behind each lookup field. */
export const LOOKUPS: Partial<Record<BuiltInField, { path: LookupPath; name: keyof Person }>> = {
  departmentId: { path: 'departments', name: 'departmentName' },
  programId: { path: 'programs', name: 'programName' },
  sessionId: { path: 'academic-sessions', name: 'sessionName' },
};

const DATES = new Set<BuiltInField>(['dateOfBirth', 'issueDate', 'validTill']);

export const INPUT_TYPES: Partial<Record<BuiltInField, string>> = {
  ...Object.fromEntries([...DATES].map((field) => [field, 'date'])),
  email: 'email',
  phone: 'tel',
};

export const visibleFields = (type: PersonType): FieldSetting[] => type.fields.filter(({ use }) => use !== 'hidden');

/** What to show for a built-in field, or null when it is empty. */
export function displayField(person: Person, field: BuiltInField): string | null {
  const lookup = LOOKUPS[field];
  const value = person[lookup ? lookup.name : field];
  if (typeof value !== 'string' || !value) return null;
  return DATES.has(field) ? formatDate(value) : value;
}

export function displayCustomField(person: Person, { key, type }: CustomField): string | null {
  const value = person.customFields[key];
  if (value === undefined || value === null) return null;
  if (type === 'yes_no') return value ? 'Yes' : 'No';
  return type === 'date' ? formatDate(String(value)) : String(value);
}

/** Field names as this person type calls them, for the history. */
export function fieldLabel(type: PersonType, name: string): string {
  if (name === 'fullName') return 'Full name';
  if (name === 'customFields') return 'Other details';
  // Lookups are recorded twice: the id and the readable name
  const field = Object.entries(LOOKUPS).find(([, lookup]) => lookup.name === name)?.[0] ?? name;
  return type.fields.find((setting) => setting.field === field)?.label ?? name;
}
