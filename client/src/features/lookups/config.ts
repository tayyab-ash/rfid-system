import type { LookupPath } from './api';

type LookupConfig = {
  path: LookupPath;
  title: string;
  description: string;
  /** Lower-case name of one entry, used in buttons and messages. */
  singular: string;
  namePlaceholder: string;
  hasCode: boolean;
  hasLevelAndDepartment: boolean;
};

export const DEPARTMENTS: LookupConfig = {
  path: 'departments',
  title: 'Departments',
  description: 'Where students and employees belong.',
  singular: 'department',
  namePlaceholder: 'Department of Computing',
  hasCode: true,
  hasLevelAndDepartment: false,
};

export const PROGRAMS: LookupConfig = {
  path: 'programs',
  title: 'Programs',
  description: 'What students are enrolled in.',
  singular: 'program',
  namePlaceholder: 'Bachelor of Science in Computer Science',
  hasCode: true,
  hasLevelAndDepartment: true,
};

export const PROGRAM_LEVELS: LookupConfig = {
  path: 'program-levels',
  title: 'Program levels',
  description: 'The choices for the level of a program.',
  singular: 'level',
  namePlaceholder: 'Bachelor',
  hasCode: false,
  hasLevelAndDepartment: false,
};

export const SESSIONS: LookupConfig = {
  path: 'academic-sessions',
  title: 'Academic sessions',
  description: 'The periods students are enrolled for.',
  singular: 'session',
  namePlaceholder: '2026-2030',
  hasCode: false,
  hasLevelAndDepartment: false,
};

export type { LookupConfig };
