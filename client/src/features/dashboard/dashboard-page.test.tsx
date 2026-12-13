import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { renderApp } from '@/test/render-app';
import { API, me, server } from '@/test/server';
import type { Dashboard } from './api';

const EMPTY: Dashboard = { people: null, cards: null, payments: null, gate: null };

function signIn(permissions: string[], dashboard: Partial<Dashboard> = {}) {
  server.use(
    http.get(`${API}/auth/me`, () => HttpResponse.json({ ...me, permissions })),
    http.get(`${API}/dashboard`, () => HttpResponse.json({ ...EMPTY, ...dashboard })),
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
    });
    const { user } = renderApp('/');
    expect(await screen.findByRole('heading', { name: 'Welcome, Ada' })).toBeInTheDocument();

    const waiting = within(screen.getByRole('region', { name: 'Waiting for you' }));
    expect(await waiting.findByRole('link', { name: /12\s*to print/ })).toHaveAttribute('href', '/print-queue');
    expect(waiting.queryByRole('link', { name: /ready for delivery/ })).not.toBeInTheDocument();

    expect(await screen.findByRole('link', { name: /Delivered\s*1,500/ })).toHaveAttribute(
      'href',
      '/cards?status=DELIVERED',
    );
    expect(screen.queryByRole('region', { name: 'People' })).not.toBeInTheDocument();

    // The numbers of a chart can be read without a mouse
    await user.click(screen.getByRole('group', { name: /Gate checks in the last 14 days/ }));
    await user.keyboard('{ArrowLeft}');
    const readout = screen.getAllByRole('status').find((element) => element.textContent?.includes('Refused'));
    expect(readout).toHaveTextContent(/40\s*Allowed\s*2\s*Refused/);
  });
});
