import * as z from 'zod';

const password = z.string().min(12, 'Use at least 12 characters').max(200, 'Use at most 200 characters');

/** Fields for choosing a new password. Spread into a z.object(). */
export const newPasswordFields = { newPassword: password, repeatPassword: z.string() };

export const passwordsMatch = {
  check: (values: { newPassword: string; repeatPassword: string }) => values.newPassword === values.repeatPassword,
  error: { path: ['repeatPassword'], message: 'The passwords do not match' },
};
