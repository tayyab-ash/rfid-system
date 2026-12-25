import type { QueryKey } from '@tanstack/react-query';
import { ME_KEY } from '@/lib/api/query-client';

/** What to load again when records of a kind changed. Kinds come from the API's audit log. */
const QUERIES: Record<string, QueryKey[]> = {
  attendance_schedule: [['attendance']],
  // The dashboard also gives the people counts in the sidebar
  card: [['cards'], ['vouchers'], ['dashboard']],
  card_type: [['card-types'], ['designs']],
  design: [['designs'], ['card-types']],
  device: [['devices'], ['scans', 'devices']],
  export: [],
  holiday: [['attendance']],
  import: [['imports']],
  notification: [['notifications']],
  // Lists of cards and scans show people as well
  person: [['people'], ['photo-submissions'], ['cards'], ['presence'], ['attendance'], ['dashboard']],
  person_type: [['person-types'], ['attendance']],
  // What a user may do can change with their roles
  role: [['roles'], ['users'], ME_KEY],
  scan: [['scans'], ['presence']],
  session: [['account', 'sessions']],
  setting: [['branding'], ['bank-details'], ['gate-rules'], ['presence'], ['attendance']],
  user: [['users'], ['roles'], ME_KEY],
};

/** Departments, programs and the like each have a kind of their own. */
const LOOKUPS: QueryKey[] = [['lookups']];

export const queriesFor = (kind: string): QueryKey[] => QUERIES[kind] ?? LOOKUPS;
