import type { PersonTypeSettings } from '../people/person-fields';
import {
  PERSON_FIELDS,
  PersonField,
  PERSON_FIELD_KEYS,
} from '../people/person-fields';
import type { PersonInput, RawValue } from '../people/person-rules';

/** Other names people use for a column, besides the field's own label. */
const ALIASES: Record<PersonField | 'fullName', string[]> = {
  fullName: ['full_name', 'name'],
  identifier: [
    'id',
    'cms_no',
    'employee_id',
    'registration_number',
    'reg_no',
    'roll_no',
  ],
  nationalId: ['cnic', 'national_id', 'nic'],
  guardianName: ['father_name', 'guardian'],
  designation: ['job_title', 'position'],
  departmentId: ['department', 'department_name', 'department_code'],
  programId: ['program', 'program_name', 'program_code'],
  sessionId: ['session', 'academic_session'],
  dateOfBirth: ['dob', 'birth_date'],
  email: ['email_address'],
  phone: ['phone_number', 'mobile', 'contact'],
  address: [],
  issueDate: ['issued_on'],
  validTill: ['valid_until', 'expiry_date'],
  notes: ['remarks'],
};

/** "Father Name", "father-name" and "father_name" are all the same. */
const normalize = (name: string): string =>
  name
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '_')
    .replace(/^_|_$/g, '');

type Target =
  | { kind: 'field'; field: PersonField | 'fullName' }
  | { kind: 'custom'; key: string };

export type ColumnPlan = {
  /** What each recognized column fills, by its name in the file. */
  targets: Map<string, Target>;
  ignored: string[];
  /** Labels of required fields that no column fills. */
  missing: string[];
};

/**
 * Decides what each column means for this person type. Labels win over the
 * general names, so a custom field can never be shadowed by an alias.
 */
export function planColumns(
  columns: string[],
  settings: PersonTypeSettings,
): ColumnPlan {
  const visible = settings.fields.filter(({ use }) => use !== 'hidden');
  const byName = new Map<string, Target>();
  const add = (name: string, target: Target): void => {
    const key = normalize(name);
    if (!byName.has(key)) byName.set(key, target);
  };
  for (const { key, label } of settings.customFields) {
    add(label, { kind: 'custom', key });
    add(key, { kind: 'custom', key });
  }
  for (const { field, label } of visible) add(label, { kind: 'field', field });
  const usable: (PersonField | 'fullName')[] = [
    'fullName',
    ...visible.map(({ field }) => field),
  ];
  for (const field of usable) {
    for (const alias of ALIASES[field]) add(alias, { kind: 'field', field });
  }

  const targets = new Map<string, Target>();
  for (const column of columns) {
    const target = byName.get(normalize(column));
    if (target) targets.set(column, target);
  }
  const filled = new Set(
    [...targets.values()].map((target) =>
      target.kind === 'field' ? target.field : `custom:${target.key}`,
    ),
  );
  const missing = [
    ...(filled.has('fullName') ? [] : ['Full name']),
    ...visible
      .filter(({ field, use }) => use === 'required' && !filled.has(field))
      .map(({ label }) => label),
    ...settings.customFields
      .filter(({ key, required }) => required && !filled.has(`custom:${key}`))
      .map(({ label }) => label),
  ];
  return {
    targets,
    ignored: columns.filter((column) => !targets.has(column)),
    missing,
  };
}

/** Finds the id of a department, program or session by its name or code. */
export type LookupFinder = (field: PersonField, text: string) => string | null;

/**
 * Turns a row into input for checkPerson(). When two columns fill the same
 * field, such as department name and code, the first one with a value counts.
 */
export function readRow(
  cells: Record<string, RawValue>,
  { targets }: ColumnPlan,
  findLookup: LookupFinder,
): { input: PersonInput; problems: Record<string, string> } {
  const input: PersonInput = { fullName: null, customFields: {} };
  const problems: Record<string, string> = {};
  for (const [column, target] of targets) {
    const raw = cells[column];
    const text = String(raw ?? '').trim();
    if (!text) continue;
    if (target.kind === 'custom') {
      input.customFields![target.key] ??= raw;
      continue;
    }
    const { field } = target;
    if (input[field]) continue;
    if (field === 'fullName' || PERSON_FIELDS[field].kind !== 'lookup') {
      input[field] = raw;
      continue;
    }
    const id = findLookup(field, text);
    if (id) input[field] = id;
    else problems[field] = `"${text}" is not in the list`;
  }
  return { input, problems };
}

/** Column names for an empty template of this person type. */
export const templateColumns = (settings: PersonTypeSettings): string[] => [
  'Full name',
  ...PERSON_FIELD_KEYS.flatMap((field) =>
    settings.fields
      .filter((setting) => setting.field === field && setting.use !== 'hidden')
      .map(({ label }) => label),
  ),
  ...settings.customFields.map(({ label }) => label),
];
