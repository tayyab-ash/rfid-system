import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { idCard } from '@/test/cards';
import { students } from '@/test/people';
import { renderApp } from '@/test/render-app';
import { API, me, server } from '@/test/server';

beforeEach(() =>
  server.use(
    http.get(`${API}/person-types`, () => HttpResponse.json([students])),
    http.get(`${API}/card-types`, () => HttpResponse.json([idCard])),
    ...['programs', 'departments', 'academic-sessions'].map((path) =>
      http.get(`${API}/${path}`, () => HttpResponse.json({ items: [], total: 0 })),
    ),
  ),
);

const signIn = (...permissions: string[]) =>
  server.use(http.get(`${API}/auth/me`, () => HttpResponse.json({ ...me, permissions })));

it('counts cards by program and leads to the people behind a number', async () => {
  signIn('report.read', 'person.read', 'card.read');
  const queries: string[] = [];
  const counts = { pending: 0, printed: 0, assigned: 0, lost: 0 };
  server.use(
    http.get(`${API}/reports/cards`, ({ request }) => {
      queries.push(new URL(request.url).search);
      return HttpResponse.json([
        { id: 'program-1', name: 'BSCS', people: 1200, neverRequested: 200, delivered: 1000, ...counts },
        { id: null, name: null, people: 3, neverRequested: 3, delivered: 0, ...counts },
      ]);
    }),
  );
  const { user } = renderApp('/reports');
  const row = within(await screen.findByRole('row', { name: /BSCS/ }));
  expect(row.getByRole('link', { name: '200' })).toHaveAttribute(
    'href',
    '/people/students?card=none&programId=program-1',
  );
  expect(screen.getByRole('row', { name: /^All 1,203 203/ })).toBeInTheDocument();
  // The people list cannot filter on "no program"
  expect(within(screen.getByRole('row', { name: /Not set/ })).queryByRole('link')).not.toBeInTheDocument();

  await user.selectOptions(screen.getByRole('combobox', { name: 'One row for each' }), 'By session');
  await screen.findByRole('columnheader', { name: 'Session' });
  expect(queries.at(-1)).toContain('groupBy=session');
  expect(screen.queryByRole('link', { name: 'Payments' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Export' })).not.toBeInTheDocument();
});
