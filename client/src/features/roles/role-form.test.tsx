import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { renderApp } from '@/test/render-app';
import { API, me, server } from '@/test/server';

it('only lets people change permissions they have themselves', async () => {
  let saved: unknown;
  server.use(
    http.get(`${API}/auth/me`, () =>
      HttpResponse.json({ ...me, permissions: ['role.read', 'role.manage', 'user.read'] }),
    ),
    http.get(`${API}/roles`, () =>
      HttpResponse.json({
        roles: [
          { id: 's', name: 'Super Admin', description: '', isSuper: true, permissions: [], userCount: 1 },
          { id: 'r', name: 'Desk', description: '', isSuper: false, permissions: ['user.manage'], userCount: 2 },
        ],
        groups: [
          {
            title: 'Users',
            byPersonType: false,
            permissions: [
              { key: 'user.read', label: 'View users' },
              { key: 'user.manage', label: 'Edit users' },
            ],
          },
        ],
        personTypes: [],
      }),
    ),
    http.put(`${API}/roles/r`, async ({ request }) => {
      saved = await request.json();
      return HttpResponse.json({});
    }),
  );
  const { user } = renderApp('/roles');
  await user.click(await screen.findByRole('button', { name: 'Actions for Desk' }));
  expect(screen.queryByRole('button', { name: 'Actions for Super Admin' })).not.toBeInTheDocument();
  expect(await screen.findByRole('menuitem', { name: 'Delete' })).toHaveAttribute('aria-disabled', 'true');

  await user.click(screen.getByRole('menuitem', { name: 'Edit' }));
  const form = within(await screen.findByRole('dialog', { name: 'Edit Desk' }));
  expect(form.getByText('Changes apply at once to 2 people.')).toBeInTheDocument();
  expect(form.getByRole('checkbox', { name: 'Edit users' })).toHaveAttribute('aria-disabled', 'true');

  await user.click(form.getByRole('checkbox', { name: 'View users' }));
  await user.click(form.getByRole('button', { name: 'Save changes' }));
  expect(await screen.findByText('Changes saved')).toBeInTheDocument();
  expect(saved).toEqual({ name: 'Desk', description: '', permissions: ['user.manage', 'user.read'] });
});

it('gives a permission for one person type, or for everyone', async () => {
  let saved: { permissions: string[] } | undefined;
  server.use(
    http.get(`${API}/auth/me`, () =>
      HttpResponse.json({ ...me, permissions: ['role.read', 'role.manage', 'person.read', 'person.manage:s'] }),
    ),
    http.get(`${API}/roles`, () =>
      HttpResponse.json({
        roles: [
          { id: 'r', name: 'Desk', description: '', isSuper: false, permissions: ['person.read:s'], userCount: 0 },
        ],
        groups: [
          {
            title: 'People',
            byPersonType: true,
            permissions: [
              { key: 'person.read', label: 'View' },
              { key: 'person.manage', label: 'Edit' },
            ],
          },
        ],
        personTypes: [
          { id: 's', pluralName: 'Students' },
          { id: 'e', pluralName: 'Employees' },
        ],
      }),
    ),
    http.put(`${API}/roles/r`, async ({ request }) => {
      saved = (await request.json()) as typeof saved;
      return HttpResponse.json({});
    }),
  );
  const { user } = renderApp('/roles');
  // The overview names the types instead of a plain check mark
  expect(await screen.findByRole('cell', { name: 'Students' })).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Actions for Desk' }));
  await user.click(await screen.findByRole('menuitem', { name: 'Edit' }));
  const form = within(await screen.findByRole('dialog'));

  // Someone limited to students cannot hand out more than that
  expect(form.getByRole('checkbox', { name: 'Edit: everyone' })).toHaveAttribute('aria-disabled', 'true');
  expect(form.getByRole('checkbox', { name: 'Edit: Employees' })).toHaveAttribute('aria-disabled', 'true');

  await user.click(form.getByRole('checkbox', { name: 'Edit: Students' }));
  await user.click(form.getByRole('checkbox', { name: 'View: everyone' }));
  expect(form.getByRole('checkbox', { name: 'View: Employees' })).toBeChecked();
  await user.click(form.getByRole('button', { name: 'Save changes' }));
  expect(await screen.findByText('Changes saved')).toBeInTheDocument();
  expect(saved?.permissions).toEqual(['person.manage:s', 'person.read']);
});
