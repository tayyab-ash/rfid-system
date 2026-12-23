import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { renderApp } from '@/test/render-app';
import { API, apiError, server } from '@/test/server';
import type { Cardholder, MyCard } from './api';

const card: MyCard = {
  id: 'card-1',
  cardNumber: '700000000001',
  cardTypeName: 'Student ID',
  status: 'DELIVERED',
  validTill: '2099-12-31',
  isExpired: false,
  createdAt: '2026-01-01T00:00:00Z',
  isCurrent: true,
  canReportLost: true,
  reprintCauses: ['LOST', 'DAMAGED'],
  reprintFee: 500,
  voucher: null,
};

const cardholder: Cardholder = {
  fullName: 'Ada Lovelace',
  identifier: 'CS-01',
  identifierLabel: 'CMS No',
  typeName: 'Student',
  departmentName: 'Computing',
  programName: null,
  sessionName: null,
  isBlocked: false,
  photo: { version: null, waitingVersion: null, refusedReason: null },
  reprintProblem: null,
  currency: 'PKR',
  cards: [card],
  cancelledRequests: [],
};

const showCardholder = (changes: Partial<Cardholder> = {}) =>
  server.use(http.get(`${API}/my`, () => HttpResponse.json({ ...cardholder, ...changes })));

it('signs in with an ID number, an email and a code, without touching the staff session', async () => {
  let signedIn = false;
  let refreshes = 0;
  server.use(
    http.get(`${API}/my`, () => (signedIn ? HttpResponse.json(cardholder) : apiError(401, 'UNAUTHENTICATED'))),
    http.post(`${API}/auth/refresh`, () => {
      refreshes += 1;
      return apiError(401, 'UNAUTHENTICATED');
    }),
    http.post(`${API}/my/sign-in`, async ({ request }) => {
      const { email } = (await request.json()) as { email: string };
      if (email !== 'ada@example.com') {
        const fields = { email: ['Not the email on record'] };
        return HttpResponse.json({ error: { code: 'VALIDATION_FAILED', message: 'Check', fields } }, { status: 400 });
      }
      return HttpResponse.json({
        expiresAt: new Date(Date.now() + 600_000).toISOString(),
        resendAt: new Date(Date.now() + 30_000).toISOString(),
      });
    }),
    http.post(`${API}/my/verify-code`, () => {
      signedIn = true;
      return new HttpResponse(null, { status: 204 });
    }),
  );
  const { user } = renderApp('/my');
  await user.type(await screen.findByLabelText('ID number'), 'CS-01');
  await user.type(screen.getByLabelText('Email'), 'eve@example.com');
  await user.click(screen.getByRole('button', { name: 'Email me a code' }));
  expect(await screen.findByText('Not the email on record')).toBeInTheDocument();
  await user.clear(screen.getByLabelText('Email'));
  await user.type(screen.getByLabelText('Email'), 'ada@example.com');
  await user.click(screen.getByRole('button', { name: 'Email me a code' }));
  await user.type(await screen.findByLabelText('6-digit code'), '123456');
  expect(await screen.findByRole('heading', { name: 'Ada Lovelace' })).toBeInTheDocument();
  expect(refreshes).toBe(0);
});

it('reports a card lost after asking', async () => {
  showCardholder();
  server.use(
    http.post(`${API}/my/cards/card-1/lost`, () =>
      HttpResponse.json({
        ...cardholder,
        cards: [{ ...card, status: 'LOST', canReportLost: false, reprintCauses: ['LOST'] }],
      }),
    ),
  );
  const { user } = renderApp('/my');
  await user.click(await screen.findByRole('button', { name: 'Report lost' }));
  const dialog = await screen.findByRole('alertdialog');
  await user.click(within(dialog).getByRole('button', { name: 'Report lost' }));
  expect(await screen.findByText('No longer works')).toBeInTheDocument();
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Report lost' })).not.toBeInTheDocument());
});

it('shows the fee and warns before it replaces a working card', async () => {
  let cause: unknown;
  showCardholder();
  server.use(
    http.post(`${API}/my/cards/card-1/reprint`, async ({ request }) => {
      ({ cause } = (await request.json()) as { cause: string });
      const voucher = { id: 'v', number: 'INV-000001', amount: 500, currency: 'PKR', status: 'PENDING' as const };
      const next = {
        ...card,
        id: 'card-2',
        status: 'PENDING' as const,
        canReportLost: false,
        reprintCauses: [],
        voucher,
      };
      return HttpResponse.json({ ...cardholder, cards: [next, { ...card, status: 'LOST', isCurrent: false }] });
    }),
  );
  const { user } = renderApp('/my');
  await user.click(await screen.findByRole('button', { name: 'Request a new card' }));
  const dialog = within(await screen.findByRole('dialog'));
  expect(dialog.getByText('PKR 500')).toBeInTheDocument();
  expect(dialog.getByText(/stops working as soon as you confirm/)).toBeInTheDocument();
  await user.selectOptions(dialog.getByLabelText('Reason'), 'My card is damaged');
  await user.click(dialog.getByRole('button', { name: 'Request new card' }));
  expect(await screen.findByText('Waiting for payment')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Download voucher' })).toBeInTheDocument();
  expect(cause).toBe('DAMAGED');
});

it('offers a blocked person no new card or photo', async () => {
  showCardholder({ isBlocked: true, reprintProblem: 'You are blocked.', cards: [{ ...card, reprintCauses: [] }] });
  renderApp('/my');
  expect(await screen.findByRole('alert')).toHaveTextContent('You are blocked');
  expect(screen.getByRole('button', { name: 'Report lost' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Request a new card' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Send a new photo' })).not.toBeInTheDocument();
});

it('says why a request was cancelled', async () => {
  showCardholder({
    cancelledRequests: [
      { id: 'card-9', cardTypeName: 'Student ID', reason: 'Fee not paid in time', cancelledAt: '2026-01-02T00:00:00Z' },
    ],
  });
  renderApp('/my');
  expect(await screen.findByText('Your request for a new Student ID was cancelled')).toBeInTheDocument();
  expect(screen.getByText('Reason: Fee not paid in time')).toBeInTheDocument();
});
