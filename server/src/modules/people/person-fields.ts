/** Built-in fields of a person that each type can show, require or rename. */
export const PERSON_FIELDS = {
  identifier: { label: 'ID number', kind: 'text' },
  nationalId: { label: 'National ID', kind: 'text' },
  guardianName: { label: 'Guardian name', kind: 'name' },
  designation: { label: 'Designation', kind: 'text' },
  departmentId: { label: 'Department', kind: 'lookup' },
  programId: { label: 'Program', kind: 'lookup' },
  sessionId: { label: 'Session', kind: 'lookup' },
  dateOfBirth: { label: 'Date of birth', kind: 'date' },
  email: { label: 'Email', kind: 'email' },
  phone: { label: 'Phone', kind: 'phone' },
  address: { label: 'Address', kind: 'text' },
  issueDate: { label: 'Issue date', kind: 'date' },
  validTill: { label: 'Valid till', kind: 'date' },
  notes: { label: 'Notes', kind: 'text' },
} as const;

export type PersonField = keyof typeof PERSON_FIELDS;
export const PERSON_FIELD_KEYS = Object.keys(PERSON_FIELDS) as PersonField[];

export const FIELD_USES = ['hidden', 'optional', 'required'] as const;
export type FieldUse = (typeof FIELD_USES)[number];

/** How one person type uses a built-in field. */
export type FieldSetting = {
  field: PersonField;
  use: FieldUse;
  label: string;
  /**
   * Layout of the digits, with # for each: "#####-#######-#". Values are
   * rewritten to match, however they were typed.
   */
  mask?: string | null;
};

export const CUSTOM_FIELD_TYPES = [
  'text',
  'number',
  'date',
  'choice',
  'yes_no',
] as const;

/** An extra field that only exists for one person type. */
export type CustomField = {
  /** Where the value is stored. Never changes once created. */
  key: string;
  label: string;
  type: (typeof CUSTOM_FIELD_TYPES)[number];
  required: boolean;
  /** The choices when type is "choice". */
  options: string[];
};

export type PersonTypeSettings = {
  fields: FieldSetting[];
  customFields: CustomField[];
};

/**
 * Reads the stored settings. A built-in field added to the code later is
 * missing in older rows and counts as hidden.
 */
export function readSettings(row: {
  fields: unknown;
  customFields: unknown;
}): PersonTypeSettings {
  const stored = row.fields as FieldSetting[];
  const missing = PERSON_FIELD_KEYS.filter(
    (field) => !stored.some((setting) => setting.field === field),
  );
  return {
    fields: [
      ...stored,
      ...missing.map((field) => ({
        field,
        use: 'hidden' as const,
        label: PERSON_FIELDS[field].label,
      })),
    ],
    customFields: row.customFields as CustomField[],
  };
}
