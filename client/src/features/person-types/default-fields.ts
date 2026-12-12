import type { FieldSetting } from './api';

const field = (field: FieldSetting['field'], label: string, use: FieldSetting['use'] = 'hidden'): FieldSetting => ({
  field,
  label,
  use,
  mask: null,
});

/** Every built-in field, with the choices a new person type starts from. */
export const DEFAULT_FIELDS: FieldSetting[] = [
  field('identifier', 'ID number', 'required'),
  field('nationalId', 'National ID'),
  field('guardianName', 'Guardian name'),
  field('designation', 'Designation'),
  field('departmentId', 'Department', 'optional'),
  field('programId', 'Program'),
  field('sessionId', 'Session'),
  field('email', 'Email', 'optional'),
  field('phone', 'Phone', 'optional'),
  field('dateOfBirth', 'Date of birth'),
  field('address', 'Address'),
  field('issueDate', 'Issue date'),
  field('validTill', 'Valid till', 'optional'),
  field('notes', 'Notes'),
];

/** What each built-in field is for, in case it has been renamed. */
export const FIELD_PURPOSE: Record<FieldSetting['field'], string> = {
  identifier: 'Unique number used to find people',
  nationalId: 'Unique government number',
  guardianName: 'Parent or guardian',
  designation: 'Job title',
  departmentId: 'From the departments list',
  programId: 'From the programs list',
  sessionId: 'From the academic sessions list',
  email: 'Email address',
  phone: 'Phone number',
  dateOfBirth: 'Date',
  address: 'Text',
  issueDate: 'Date',
  validTill: 'Last day their card works',
  notes: 'Text',
};
