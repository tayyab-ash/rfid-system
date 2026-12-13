import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { renderApp } from '@/test/render-app';
import { API, me, server } from '@/test/server';
import type { View } from './api';

it('saves the filters under a name and brings them back, with the search text', async () => {
  const views: View[] = [];
  server.use(
    http.get(`${API}/auth/me`, () => HttpResponse.json({ ...me, permissions: ['card.read'] })),
    http.get(`${API}/departments`, () => HttpResponse.json({ items: [], total: 0 })),
    http.get(`${API}/cards`, () => HttpResponse.json({ items: [], total: 0 })),
    http.get(`${API}/views`, () => HttpResponse.json(views)),
    http.post(`${API}/views`, async ({ request }) => {
      const view = { id: 'view-1', ...((await request.json()) as Omit<View, 'id'>) };
      views.push(view);
      return HttpResponse.json(view, { status: 201 });
    }),
  );
  const { user, location } = renderApp('/cards?status=LOST&q=khan&page=3');
  await user.click(await screen.findByRole('button', { name: 'Saved views' }));
  await user.click(await screen.findByRole('menuitem', { name: 'Save current view…' }));
  const dialog = within(await screen.findByRole('alertdialog', { name: 'Save this view' }));
  await user.type(dialog.getByLabelText('Name'), 'Lost Khans');
  await user.click(dialog.getByRole('button', { name: 'Save view' }));
  await waitFor(() => expect(views).toHaveLength(1));
  expect(views[0]).toMatchObject({ table: 'cards', name: 'Lost Khans', query: 'q=khan&status=LOST' });
  await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());

  // Choosing it again clears the filters, and once more brings them back
  const choose = async () => {
    await user.click(screen.getByRole('button', { name: 'Saved views' }));
    await user.click(await screen.findByRole('menuitemcheckbox', { name: 'Lost Khans' }));
  };
  await choose();
  await waitFor(() => expect(location()).toBe('/cards'));
  expect(screen.getByRole('searchbox')).toHaveValue('');
  await choose();
  await waitFor(() => expect(location()).toBe('/cards?q=khan&status=LOST'));
  expect(screen.getByRole('searchbox')).toHaveValue('khan');
});
