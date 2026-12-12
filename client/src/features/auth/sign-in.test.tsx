import { screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { renderApp } from '@/test/render-app';
import { API, apiError, me, server } from '@/test/server';

/** A fake API where 123456 is the correct code. */
function useFakeAuth() {
  let signedIn = false;
  server.use(
    http.get(`${API}/auth/me`, () => (signedIn ? HttpResponse.json(me) : apiError(401, 'UNAUTHENTICATED'))),
    http.post(`${API}/auth/sign-in`, () =>
      HttpResponse.json({
        destination: 'a***@example.com',
        expiresAt: new Date(Date.now() + 600_000).toISOString(),
        resendAt: new Date(Date.now() + 30_000).toISOString(),
      }),
    ),
    http.post(`${API}/auth/verify-otp`, async ({ request }) => {
      const { otp } = (await request.json()) as { otp: string };
      if (otp !== '123456') return apiError(401, 'OTP_INVALID', 'That code is not correct.');
      signedIn = true;
      return new HttpResponse(null, { status: 204 });
    }),
    http.post(`${API}/auth/sign-out`, () => {
      signedIn = false;
      return new HttpResponse(null, { status: 204 });
    }),
  );
}

async function submitPassword(user: ReturnType<typeof renderApp>['user']) {
  await user.type(await screen.findByLabelText('Email'), 'ada@example.com');
  await user.type(screen.getByLabelText('Password'), 'secret');
  await user.click(screen.getByRole('button', { name: 'Continue' }));
}

describe('signing in', () => {
  it('returns to the requested page, recovers from a wrong code, and signs out', async () => {
    useFakeAuth();
    const { user, location } = renderApp('/account/profile?tab=1');
    await submitPassword(user);

    const code = await screen.findByLabelText('6-digit code');
    await user.type(code, '000000');
    expect(await screen.findByText('That code is not correct.')).toBeInTheDocument();
    expect(code).toHaveValue('');
    expect(code).toHaveFocus();

    await user.keyboard('123456');
    expect(await screen.findByRole('heading', { name: 'Your profile' })).toBeInTheDocument();
    expect(location()).toBe('/account/profile?tab=1');

    await user.click(screen.getByRole('button', { name: /Ada Lovelace/ }));
    await user.click(await screen.findByRole('menuitem', { name: 'Sign out' }));
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
  });

  it('checks fields before calling the API', async () => {
    const { user } = renderApp('/sign-in');
    await user.click(await screen.findByRole('button', { name: 'Continue' }));
    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument();
    expect(screen.getByText('Enter your password')).toBeInTheDocument();
  });

  it.each(['//evil.example', 'https://evil.example', '/\\evil.example'])(
    'ignores a redirect to another site: %s',
    async (next) => {
      server.use(http.get(`${API}/auth/me`, () => HttpResponse.json(me)));
      const { location } = renderApp(`/sign-in?next=${encodeURIComponent(next)}`);
      await waitFor(() => expect(location()).toBe('/account/profile'));
    },
  );

  it('offers a retry when the API is unreachable, rather than signing out', async () => {
    server.use(http.get(`${API}/auth/me`, () => apiError(500, 'INTERNAL_ERROR', 'Something went wrong on our side.')));
    const { user } = renderApp('/account/profile');
    expect(await screen.findByText('Something went wrong on our side.')).toBeInTheDocument();

    server.use(http.get(`${API}/auth/me`, () => HttpResponse.json(me)));
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'Your profile' })).toBeInTheDocument();
  });
});
