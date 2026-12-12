import { screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { renderApp } from '@/test/render-app';
import { API, apiError, server } from '@/test/server';

async function fill(user: ReturnType<typeof renderApp>['user'], password: string, repeat = password) {
  await user.type(await screen.findByLabelText('New password'), password);
  await user.type(screen.getByLabelText('Repeat password'), repeat);
  await user.click(screen.getByRole('button', { name: 'Save password' }));
}

describe('choosing a password from an emailed link', () => {
  it('sends the token from the link, then leads to sign-in', async () => {
    let body: unknown;
    server.use(
      http.post(`${API}/auth/set-password`, async ({ request }) => {
        body = await request.json();
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const { user } = renderApp('/set-password#the-token');
    await fill(user, 'correct horse battery');
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    expect(body).toEqual({ token: 'the-token', password: 'correct horse battery' });
  });

  it('checks length and repetition first', async () => {
    const { user } = renderApp('/set-password#the-token');
    await fill(user, 'short', 'other');
    expect(await screen.findByText('Use at least 12 characters')).toBeInTheDocument();
  });

  it('offers a new link when this one no longer works', async () => {
    server.use(http.post(`${API}/auth/set-password`, () => apiError(400, 'LINK_EXPIRED', 'This link has expired.')));
    const { user } = renderApp('/set-password#old');
    await fill(user, 'correct horse battery');
    expect(await screen.findByText('This link has expired.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ask for a new link' })).toHaveAttribute('href', '/forgot-password');
  });
});
