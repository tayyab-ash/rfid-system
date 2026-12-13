import type { Person } from '@/features/people/api';
import type { PersonType } from '@/features/person-types/api';

export const students: PersonType = {
  id: 'type-s',
  key: 'students',
  name: 'Student',
  pluralName: 'Students',
  isActive: true,
  fields: [
    { field: 'identifier', use: 'required', label: 'CMS No', mask: null },
    { field: 'validTill', use: 'optional', label: 'Valid till', mask: null },
    { field: 'guardianName', use: 'hidden', label: 'Guardian', mask: null },
    { field: 'departmentId', use: 'hidden', label: 'Department', mask: null },
  ],
  customFields: [{ key: 'hostel', label: 'Hostel', type: 'yes_no', required: false, options: [] }],
};

export const employees: PersonType = {
  ...students,
  id: 'type-e',
  key: 'employees',
  name: 'Employee',
  pluralName: 'Employees',
  customFields: [],
};

export const person = (changes: Partial<Person> = {}): Person => ({
  id: 'person-1',
  typeId: students.id,
  identifier: 'CS-01',
  fullName: 'Ada Lovelace',
  nationalId: null,
  guardianName: null,
  designation: null,
  departmentId: null,
  departmentName: null,
  programId: null,
  programName: null,
  sessionId: null,
  sessionName: null,
  dateOfBirth: null,
  email: null,
  phone: null,
  address: null,
  issueDate: null,
  validTill: '2030-12-31',
  notes: null,
  photoVersion: null,
  state: 'active',
  cardStatus: 'NONE',
  blockReason: null,
  customFields: { hostel: true },
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  ...changes,
});
