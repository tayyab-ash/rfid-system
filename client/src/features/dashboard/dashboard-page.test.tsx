import { cleanup, screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { card } from '@/test/cards';
import { renderApp } from '@/test/render-app';
import { API, me, server } from '@/test/server';
import type { Dashboard } from './api';

const EMPTY: Dashboard = { people: null, cards: null, payments: null, gate: null, inside: null };

function signIn(permissions: string[], dashboard: Partial<Dashboard> = {}) {
  server.use(
    http.get(`${API}/auth/me`, () => HttpResponse.json({ ...me, permissions })),
    http.get(`${API}/dashboard`, () => HttpResponse.json({ ...EMPTY, ...dashboard })),
    http.get(`${API}/cards`, () => HttpResponse.json({ items: [card()], total: 1 })),
    http.get(`${API}/cards/queues`, () => HttpResponse.json({ print: 12, assign: 0, deliver: 3, pay: 0 })),
  );
}

describe('dashboard', () => {
  it('shows the work and numbers that fit the permissions', async () => {
    signIn(['card.print', 'card.read', 'scan.read'], {
      cards: {
        byStatus: [{ status: 'DELIVERED', count: 1500 }],
        requested: [
          { date: '2026-01-01', count: 0 },
          { date: '2026-01-02', count: 7 },
        ],
      },
      gate: [{ date: '2026-01-02', allowed: 40, refused: 2 }],
      inside: 87,
    });
    const { user } = renderApp('/');
    expect(await screen.findByRole('heading', { name: 'Overview' })).toBeInTheDocument();

    const waiting = within(await screen.findByRole('region', { name: 'Waiting on you' }));
    expect(await waiting.findByText('Cards to print')).toHaveTextContent('12');
    expect(waiting.getByRole('link', { name: 'Open print queue' })).toHaveAttribute('href', '/print-queue');
    expect(waiting.queryByRole('link', { name: 'Hand out cards' })).not.toBeInTheDocument();
    expect(await screen.findByRole('rowheader', { name: /Ada Lovelace/ })).toBeInTheDocument();

    expect(await screen.findByRole('link', { name: /Delivered\s*1,500/ })).toHaveAttribute(
      'href',
      '/cards?status=DELIVERED',
    );
    expect(screen.getByText('87')).toBeInTheDocument();
    // Without person.read there are no numbers about people
    expect(screen.queryByText('Students')).not.toBeInTheDocument();

    // The numbers of a chart can be read without a mouse
    await user.click(screen.getByRole('group', { name: /Gate checks in the last 14 days/ }));
    await user.keyboard('{ArrowLeft}');
    const readout = screen.getAllByRole('status').find((element) => element.textContent?.includes('Refused'));
    expect(readout).toHaveTextContent(/40\s*Allowed\s*2\s*Refused/);
  });

  it('hides the fees, and remembers it', async () => {
    signIn(['payment.read'], {
      payments: { paidThisMonth: [{ amount: 76500, currency: 'PKR', count: 153 }], unpaid: [] },
    });
    const { user } = renderApp('/');
    expect(await screen.findByText('PKR 76,500')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Hide the amount' }));
    expect(screen.queryByText('PKR 76,500')).not.toBeInTheDocument();

    cleanup();
    renderApp('/');
    expect(await screen.findByRole('button', { name: 'Show the amount' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByText('PKR 76,500')).not.toBeInTheDocument();
  });
});
