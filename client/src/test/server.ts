import { http, HttpResponse, type JsonBodyType } from 'msw';
import { setupServer } from 'msw/node';
import type { Me } from '@/features/auth/api';

export const API = 'http://localhost:3000/api/v1';

export const me: Me = {
  id: 'user-1',
  email: 'ada@example.com',
  firstName: 'Ada',
  lastName: 'Lovelace',
  phone: null,
  lastLoginAt: null,
};

export const apiError = (status: number, code: string, message = code) =>
  HttpResponse.json<JsonBodyType>({ error: { code, message } }, { status });

/** Signed out by default; tests override what they need. */
export const server = setupServer(
  http.get(`${API}/auth/me`, () => apiError(401, 'UNAUTHENTICATED')),
  http.post(`${API}/auth/refresh`, () => apiError(401, 'UNAUTHENTICATED')),
);
