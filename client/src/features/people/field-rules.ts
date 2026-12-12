import * as z from 'zod';
import type { FieldSetting } from '@/features/person-types/api';

// Quick checks while filling in the form. The API has the final say: see
// checkPerson() in server/src/modules/people/person-rules.ts.

/** Letters of any alphabet, and spaces. */
export const checkName = (text: string): true | string =>
  !text.trim() || /^[\p{L}\p{M}\s]+$/u.test(text) || 'Use only letters and spaces';

const countDigits = (mask: string): number => mask.split('#').length - 1;

/** Returns what is wrong with a built-in field's value, or true. */
export function checkField({ field, mask }: FieldSetting, value: string): true | string {
  const text = value.trim();
  if (!text) return true;
  if (mask) {
    const isComplete = /^[\d\s\-/.]+$/.test(text) && text.replace(/\D/g, '').length === countDigits(mask);
    return isComplete || `Enter ${countDigits(mask)} digits, like ${mask.replace(/#/g, '0')}`;
  }
  if (field === 'guardianName') return checkName(text);
  if (field === 'email') return z.email().safeParse(text).success || 'This is not a valid email address';
  if (field === 'phone') return /^\+?[\d\s()-]{5,25}$/.test(text) || 'This is not a valid phone number';
  return true;
}

/**
 * Adds the mask's separators while typing: "3520212" becomes "35202-12". Text
 * that does not fit is returned unchanged, so nothing typed is ever lost.
 */
export function formatWithMask(text: string, mask: string): string {
  const digits = text.replace(/\D/g, '');
  if (!/^[\d\s\-/.]*$/.test(text) || digits.length > countDigits(mask)) return text;
  let result = '';
  let next = 0;
  for (const character of mask) {
    if (next === digits.length) break;
    result += character === '#' ? digits[next++] : character;
  }
  return result;
}
