import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { renderApp } from '@/test/render-app';
import { API, me, server } from '@/test/server';

it('opens from the user menu and changes the name everywhere', async () => {
  let sent: unknown;
  server.use(
    http.get(`${API}/auth/me`, () => HttpResponse.json(me)),
    http.get(`${API}/auth/sessions`, () => HttpResponse.json({ items: [], total: 0 })),
    http.put(`${API}/auth/me`, async ({ request }) => {
      sent = await request.json();
      return HttpResponse.json({ ...me, lastName: 'King' });
    }),
  );
  const { user } = renderApp('/account/sessions');
  await user.click(await screen.findByRole('button', { name: /Ada Lovelace/ }));
  await user.click(await screen.findByRole('menuitem', { name: 'Your profile' }));

  await user.click(await screen.findByRole('button', { name: 'Edit' }));
  const form = within(await screen.findByRole('dialog', { name: 'Edit your profile' }));
  await user.clear(form.getByLabelText('Last name'));
  await user.type(form.getByLabelText('Last name'), 'King');
  await user.click(form.getByRole('button', { name: 'Save changes' }));
  expect(await screen.findByRole('button', { name: /Ada King/ })).toBeInTheDocument();
  expect(sent).toEqual({ firstName: 'Ada', lastName: 'King', phone: '' });
});
