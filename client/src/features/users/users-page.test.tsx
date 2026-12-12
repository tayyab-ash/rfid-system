import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import type { Permission } from '@/features/auth/current-user';
import { renderApp } from '@/test/render-app';
import { API, me, server } from '@/test/server';
import type { User } from './api';

const user = (changes: Partial<User>): User => ({
  id: 'user-2',
  email: 'grace@example.com',
  firstName: 'Grace',
  lastName: 'Hopper',
  phone: null,
  status: 'active',
  lastLoginAt: null,
  createdAt: '2026-01-01T00:00:00Z',
  roles: [{ id: 'role-1', name: 'HR' }],
  canManage: true,
  ...changes,
});

function useFakeUsers(permissions: Permission[], users = [user({})]) {
  const queries: URLSearchParams[] = [];
  server.use(
    http.get(`${API}/auth/me`, () => HttpResponse.json({ ...me, permissions })),
    http.get(`${API}/users`, ({ request }) => {
      queries.push(new URL(request.url).searchParams);
      return HttpResponse.json({ items: users, total: users.length });
    }),
    http.get(`${API}/users/assignable-roles`, () =>
      HttpResponse.json([
        { id: 'role-1', name: 'HR' },
        { id: 'role-2', name: 'Finance' },
      ]),
    ),
  );
  return { queries };
}

describe('users page', () => {
  it('is closed, and absent from the sidebar, without permission', async () => {
    useFakeUsers([]);
    renderApp('/users');
    expect(await screen.findByText("You don't have access to this page")).toBeInTheDocument();
    // The breadcrumb also names the page, so look only at links that lead somewhere
    const targets = screen.getAllByRole('link').map((link) => link.getAttribute('href'));
    expect(targets).toContain('/account/profile');
    expect(targets).not.toContain('/users');
  });

  it('offers no actions to someone who may only look', async () => {
    useFakeUsers(['user.read']);
    renderApp('/users');
    expect(await screen.findByText('grace@example.com')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Invite user' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Actions for/ })).not.toBeInTheDocument();
  });

  it('offers no actions on people with more access, nor disabling yourself', async () => {
    useFakeUsers(
      ['user.read', 'user.manage'],
      [
        user({ id: me.id, firstName: 'Ada', lastName: 'Lovelace' }),
        user({ id: 'boss', firstName: 'The', lastName: 'Boss', canManage: false }),
      ],
    );
    const { user: mouse } = renderApp('/users');
    await mouse.click(await screen.findByRole('button', { name: 'Actions for Ada Lovelace' }));
    expect(await screen.findByRole('menuitem', { name: 'Edit' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Disable' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Actions for The Boss' })).not.toBeInTheDocument();
  });

  it('searches after a pause, from the first page', async () => {
    const { queries } = useFakeUsers(['user.read']);
    const { user: mouse, location } = renderApp('/users?page=3');
    await mouse.type(await screen.findByRole('searchbox'), 'grace');
    await waitFor(() => expect(location()).toBe('/users?q=grace'));
    await waitFor(() => expect(queries.at(-1)?.get('q')).toBe('grace'));
    // One request for the page itself and one for the finished word
    expect(queries).toHaveLength(2);

    await mouse.selectOptions(screen.getByRole('combobox', { name: 'All statuses' }), 'Invited');
    await waitFor(() => expect(queries.at(-1)?.get('status')).toBe('invited'));
  });

  it('invites a person, showing an API error on its field first', async () => {
    useFakeUsers(['user.read', 'user.manage']);
    const bodies: unknown[] = [];
    server.use(
      http.post(`${API}/users`, async ({ request }) => {
        bodies.push(await request.json());
        return bodies.length === 1
          ? HttpResponse.json(
              { error: { code: 'CONFLICT', message: 'Conflict', fields: { email: ['This is already in use.'] } } },
              { status: 409 },
            )
          : HttpResponse.json({ user: user({ email: 'new@example.com' }), emailSent: true }, { status: 201 });
      }),
    );
    const { user: mouse } = renderApp('/users');
    await mouse.click(await screen.findByRole('button', { name: 'Invite user' }));
    const panel = await screen.findByRole('dialog', { name: 'Invite a user' });
    const form = within(panel);
    await mouse.type(form.getByLabelText('First name'), 'Alan');
    await mouse.type(form.getByLabelText('Last name'), 'Turing');
    await mouse.type(form.getByLabelText('Email'), 'new@example.com');
    await mouse.click(await form.findByRole('checkbox', { name: 'Finance' }));
    await mouse.click(form.getByRole('button', { name: 'Send invite' }));
    expect(await form.findByText('This is already in use.')).toBeInTheDocument();

    await mouse.click(form.getByRole('button', { name: 'Send invite' }));
    expect(await screen.findByText('Invite sent to new@example.com')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(bodies[1]).toEqual({
      firstName: 'Alan',
      lastName: 'Turing',
      email: 'new@example.com',
      phone: '',
      roleIds: ['role-2'],
    });
  });
});
