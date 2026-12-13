import { isEmail } from 'class-validator';
import { parseDate } from '../../common/dates';
import {
  CustomField,
  FieldSetting,
  PERSON_FIELDS,
  PersonField,
  PersonTypeSettings,
} from './person-fields';

export type RawValue = string | number | boolean | Date | null | undefined;
export type CustomValue = string | number | boolean;

export type PersonInput = { fullName: RawValue } & Partial<
  Record<PersonField, RawValue>
> & { customFields?: Record<string, RawValue> };

/** Clean values. Dates are "YYYY-MM-DD". Hidden fields are left out. */
export type PersonValues = {
  fullName: string;
  identifier: string;
  customFields: Record<string, CustomValue>;
} & Partial<Record<Exclude<PersonField, 'identifier'>, string | null>>;

/** Problems by field; custom fields as "customFields.<key>". */
export type Problems = Record<string, string>;

type Result = { values: PersonValues; problems: Problems };

const MAX_LENGTH: Partial<Record<PersonField, number>> = {
  identifier: 50,
  address: 500,
  notes: 1000,
};

const toText = (value: RawValue): string => {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return parseDate(value) ?? '';
  return String(value).trim().replace(/\s+/g, ' ');
};

/** Letters of any alphabet, so Urdu names work too, and spaces. */
const isName = (text: string): boolean => /^[\p{L}\p{M} ]+$/u.test(text);
const NAME_PROBLEM = 'Use only letters and spaces';

/** Rewrites digits into the mask. Null when the number of digits is wrong. */
export function applyMask(text: string, mask: string): string | null {
  const digits = text.replace(/\D/g, '');
  const isOnlyDigits = /^[\d\s\-/.]+$/.test(text);
  if (!isOnlyDigits || digits.length !== mask.split('#').length - 1) {
    return null;
  }
  let next = 0;
  return mask.replace(/#/g, () => digits[next++]);
}

const describeMask = (mask: string): string =>
  `Enter ${mask.split('#').length - 1} digits, like ${mask.replace(/#/g, '0')}`;

/**
 * The one place that decides whether a person's details are acceptable. The
 * form and the file import both use it, so they can never disagree.
 */
export function checkPerson(
  settings: PersonTypeSettings,
  input: PersonInput,
): Result {
  const problems: Problems = {};
  const values: PersonValues = {
    fullName: toText(input.fullName),
    identifier: '',
    customFields: {},
  };
  if (!values.fullName) problems.fullName = 'Enter a name';
  else if (values.fullName.length > 100) {
    problems.fullName = 'Use at most 100 characters';
  } else if (!isName(values.fullName)) problems.fullName = NAME_PROBLEM;

  for (const setting of settings.fields) {
    const { field, use, label } = setting;
    if (use === 'hidden' && field !== 'identifier') continue;
    const raw = input[field];
    if (!toText(raw)) {
      if (use === 'required' || field === 'identifier') {
        problems[field] = `${label} is required`;
      } else {
        values[field] = null;
      }
      continue;
    }
    const checked = checkField(setting, raw);
    if ('problem' in checked) problems[field] = checked.problem;
    else values[field] = checked.value;
  }

  for (const custom of settings.customFields) {
    const raw = input.customFields?.[custom.key];
    const name = `customFields.${custom.key}`;
    if (!toText(raw)) {
      if (custom.required) problems[name] = `${custom.label} is required`;
      continue;
    }
    const checked = checkCustomField(custom, raw);
    if ('problem' in checked) problems[name] = checked.problem;
    else values.customFields[custom.key] = checked.value;
  }

  return { values, problems };
}

type Checked<T> = { value: T } | { problem: string };

function checkField(setting: FieldSetting, raw: RawValue): Checked<string> {
  const text = toText(raw);
  const max = MAX_LENGTH[setting.field] ?? 200;
  if (text.length > max) return { problem: `Use at most ${max} characters` };

  if (setting.mask) {
    const value = applyMask(text, setting.mask);
    return value ? { value } : { problem: describeMask(setting.mask) };
  }
  switch (PERSON_FIELDS[setting.field].kind) {
    case 'name':
      return isName(text) ? { value: text } : { problem: NAME_PROBLEM };
    case 'date':
      return checkDate(raw, text);
    case 'email':
      return isEmail(text)
        ? { value: text.toLowerCase() }
        : { problem: 'This is not a valid email address' };
    case 'phone':
      return /^\+?[\d\s()-]{5,25}$/.test(text)
        ? { value: text.replace(/[\s()-]/g, '') }
        : { problem: 'This is not a valid phone number' };
    default:
      return {
        value: setting.field === 'identifier' ? text.toUpperCase() : text,
      };
  }
}

function checkCustomField(
  field: CustomField,
  raw: RawValue,
): Checked<CustomValue> {
  const text = toText(raw);
  switch (field.type) {
    case 'number': {
      const value = Number(text);
      return Number.isFinite(value)
        ? { value }
        : { problem: 'This is not a number' };
    }
    case 'date':
      return checkDate(raw, text);
    case 'choice': {
      const value = field.options.find(
        (option) => option.toLowerCase() === text.toLowerCase(),
      );
      return value
        ? { value }
        : { problem: `Use one of: ${field.options.join(', ')}` };
    }
    case 'yes_no': {
      if (/^(yes|y|true|1)$/i.test(text)) return { value: true };
      if (/^(no|n|false|0)$/i.test(text)) return { value: false };
      return { problem: 'Use yes or no' };
    }
    default:
      return text.length <= 500
        ? { value: text }
        : { problem: 'Use at most 500 characters' };
  }
}

function checkDate(raw: RawValue, text: string): Checked<string> {
  const value = parseDate(raw instanceof Date ? raw : text);
  return value
    ? { value }
    : { problem: 'Use a date like 2026-01-31 or 31/01/2026' };
}

/** What is needed to check that a program fits a person's department. */
export type ProgramHome = {
  name: string;
  departmentId: string | null;
  departmentName: string | null;
};

/**
 * A program is chosen after the department, and must belong to it. When the
 * person type hides the department, there is nothing to check. Returns the
 * problem, if any.
 */
export function fitProgram(
  values: PersonValues,
  program: ProgramHome | undefined,
): string | null {
  if (values.departmentId === null) return 'Choose a department first';
  if (!program?.departmentId) return null;
  if (
    values.departmentId !== undefined &&
    values.departmentId !== program.departmentId
  ) {
    return `${program.name} belongs to ${program.departmentName}. Choose a program of the chosen department.`;
  }
  return null;
}
