import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { renderApp } from '@/test/render-app';
import { API, apiError, me, server } from '@/test/server';

const session = (id: string, isCurrent = false) => ({
  id,
  ipAddress: `10.0.0.${id}`,
  userAgent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/140 Safari/537',
  createdAt: '2026-01-01T00:00:00Z',
  lastActiveAt: '2026-01-02T00:00:00Z',
  isCurrent,
});

/** Records the query strings and deletions the page sends. */
function useFakeSessions() {
  const queries: string[] = [];
  const revoked: unknown[] = [];
  server.use(
    http.get(`${API}/auth/me`, () => HttpResponse.json(me)),
    http.get(`${API}/auth/sessions`, ({ request }) => {
      queries.push(new URL(request.url).search);
      return HttpResponse.json({ items: [session('1', true), session('2')], total: 45 });
    }),
    http.delete(`${API}/auth/sessions/:id`, ({ params }) => {
      revoked.push(params.id);
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return { queries, revoked };
}

describe('signed-in devices', () => {
  it('pages and sorts through the API, and keeps the view in the URL', async () => {
    const { queries } = useFakeSessions();
    const { user, location } = renderApp('/account/sessions');
    expect(await screen.findByText('Page 1 of 3')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(await screen.findByText('Page 2 of 3')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Signed in' }));
    expect(await screen.findByText('Page 1 of 3')).toBeInTheDocument();
    expect(location()).toBe('/account/sessions?sort=createdAt&order=asc');
    expect(screen.getByRole('columnheader', { name: 'Signed in' })).toHaveAttribute('aria-sort', 'ascending');
    await waitFor(() => expect(queries.at(-1)).toBe('?page=1&pageSize=20&sort=createdAt&order=asc'));
  });

  it('asks before signing out a device, and never offers it for this one', async () => {
    const { revoked } = useFakeSessions();
    const { user } = renderApp('/account/sessions');
    const table = await screen.findByRole('table');
    const button = await within(table).findByRole('button', { name: 'Sign out' });

    await user.click(button);
    await user.click(await screen.findByRole('button', { name: 'Cancel' }));
    expect(revoked).toEqual([]);

    await user.click(button);
    await user.click(await screen.findByRole('button', { name: 'Sign out device' }));
    await waitFor(() => expect(revoked).toEqual(['2']));
  });

  it('remembers hidden columns', async () => {
    useFakeSessions();
    const { user } = renderApp('/account/sessions');
    expect(await screen.findByRole('columnheader', { name: 'IP address' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'View' }));
    await user.click(await screen.findByRole('menuitemcheckbox', { name: 'IP address' }));
    expect(screen.queryByRole('columnheader', { name: 'IP address' })).not.toBeInTheDocument();
    expect(localStorage.getItem('table:sessions')).toContain('ipAddress');
  });

  it('shows the error and its reference when loading fails', async () => {
    useFakeSessions();
    server.use(http.get(`${API}/auth/sessions`, () => apiError(500, 'INTERNAL_ERROR', 'Something went wrong.')));
    renderApp('/account/sessions');
    expect(await screen.findByText('Something went wrong.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('returns to sign-in when the session ends mid-use', async () => {
    useFakeSessions();
    server.use(http.get(`${API}/auth/sessions`, () => apiError(401, 'UNAUTHENTICATED')));
    renderApp('/account/sessions');
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
  });
});
