import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { card, voucher } from '@/test/cards';
import { renderApp } from '@/test/render-app';
import { API, me, server } from '@/test/server';

it('records a payment after showing the amount and the person', async () => {
  let sent: unknown;
  let status: 'PENDING' | 'PAID' = 'PENDING';
  const row = () => {
    const { person, cardType, id, cardNumber } = card();
    return {
      ...voucher(status),
      reference: status === 'PAID' ? 'SLIP-9' : null,
      paidAt: status === 'PAID' ? '2026-01-02T00:00:00Z' : null,
      receivedByName: status === 'PAID' ? 'Ada' : null,
      createdAt: '2026-01-01T00:00:00Z',
      person,
      cardType,
      cardId: id,
      cardNumber,
      cardStatus: 'PENDING',
    };
  };
  server.use(
    http.get(`${API}/auth/me`, () => HttpResponse.json({ ...me, permissions: ['payment.manage'] })),
    http.get(`${API}/vouchers`, () => HttpResponse.json({ items: [row()], total: 12, totalAmount: 6000 })),
    http.post(`${API}/vouchers/voucher-1/pay`, async ({ request }) => {
      sent = await request.json();
      status = 'PAID';
      return HttpResponse.json(row());
    }),
  );
  const { user } = renderApp('/payments');
  expect(await screen.findByText('Sum: Rs. 6,000')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Record payment' }));
  const dialog = within(await screen.findByRole('alertdialog', { name: 'Record Rs. 500 from Ada Lovelace?' }));
  await user.type(dialog.getByLabelText(/Bank slip/), 'SLIP-9');
  await user.click(dialog.getByRole('button', { name: 'Record payment' }));
  expect(await screen.findByText('Ada, SLIP-9')).toBeInTheDocument();
  expect(sent).toEqual({ reference: 'SLIP-9' });
  expect(screen.queryByRole('button', { name: 'Record payment' })).not.toBeInTheDocument();
});
