import { http, HttpResponse, type JsonBodyType } from 'msw';
import { setupServer } from 'msw/node';
import type { Me } from '@/features/auth/api';
import type { Branding } from '@/features/branding/api';

export const API = 'http://localhost:3000/api/v1';

export const me: Me = {
  id: 'user-1',
  email: 'ada@example.com',
  firstName: 'Ada',
  lastName: 'Lovelace',
  phone: null,
  lastLoginAt: null,
  permissions: [],
};

export const apiError = (status: number, code: string, message = code) =>
  HttpResponse.json<JsonBodyType>({ error: { code, message } }, { status });

const branding: Branding = { name: 'Acme College', color: '#0e6b5c', logoVersion: null };

/** Signed out by default; tests override what they need. */
export const server = setupServer(
  http.get(`${API}/person-types`, () => HttpResponse.json([])),
  http.get(`${API}/card-types`, () => HttpResponse.json([])),
  http.get(`${API}/views`, () => HttpResponse.json([])),
  http.get(`${API}/person-drafts`, () => HttpResponse.json([])),
  http.get(`${API}/dashboard`, () =>
    HttpResponse.json({ people: null, cards: null, payments: null, gate: null, inside: null }),
  ),
  http.get(`${API}/notifications`, () => HttpResponse.json({ items: [], unread: 0 })),
  http.get(`${API}/cards/queues`, () => HttpResponse.json({ print: 0, assign: 0, deliver: 0, pay: 0 })),
  http.get(`${API}/settings/branding`, () => HttpResponse.json(branding)),
  http.get(`${API}/auth/me`, () => apiError(401, 'UNAUTHENTICATED')),
  http.post(`${API}/auth/refresh`, () => apiError(401, 'UNAUTHENTICATED')),
);
