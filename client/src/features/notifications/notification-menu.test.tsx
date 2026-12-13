import { act, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { renderApp } from '@/test/render-app';
import { API, me, server } from '@/test/server';
import { receive } from '@/test/socket';
import type { Notification } from './api';

const news: Notification = {
  id: 'news-1',
  kind: 'CARD_REFUSED',
  count: 2,
  subject: 'Ada Lovelace',
  detail: 'Card reported lost. Main gate',
  entityId: 'person-1',
  isRead: false,
  createdAt: '2026-01-01T08:00:00Z',
};

it('announces news live and marks it as read when opened', async () => {
  let items: Notification[] = [];
  const read: unknown[] = [];
  server.use(
    http.get(`${API}/auth/me`, () => HttpResponse.json({ ...me, permissions: ['scan.read'] })),
    http.get(`${API}/scans/devices`, () => HttpResponse.json([])),
    http.get(`${API}/scans`, () => HttpResponse.json({ items: [], total: 0 })),
    http.get(`${API}/notifications`, () =>
      HttpResponse.json({ items, unread: items.filter(({ isRead }) => !isRead).length }),
    ),
    http.post(`${API}/notifications/read`, async ({ request }) => {
      read.push(await request.json());
      items = items.map((item) => ({ ...item, isRead: true }));
      return new HttpResponse(null, { status: 204 });
    }),
  );
  const { user, location } = renderApp('/account/profile');
  await screen.findByRole('button', { name: 'Notifications' });

  items = [news];
  act(() => receive('changed', ['notification']));
  await user.click(await screen.findByRole('button', { name: 'Notifications, 1 unread' }));
  await user.click(await screen.findByRole('menuitem', { name: /Refused at the gate 2 times/ }));
  // The page loads on demand, and the address changes once it is there
  await waitFor(() => expect(location()).toBe('/scans?personId=person-1'));
  expect(await screen.findByRole('button', { name: 'Notifications' })).toBeInTheDocument();
  expect(read).toEqual([{ ids: ['news-1'] }]);
});
