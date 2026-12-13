import { screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { person, students } from '@/test/people';
import { renderApp } from '@/test/render-app';
import { API, me, server } from '@/test/server';

it('finds pages and people from the keyboard', async () => {
  const searches: (string | null)[] = [];
  server.use(
    http.get(`${API}/auth/me`, () => HttpResponse.json({ ...me, permissions: ['person.read', 'audit.read'] })),
    http.get(`${API}/person-types`, () => HttpResponse.json([students])),
    http.get(`${API}/people`, ({ request }) => {
      searches.push(new URL(request.url).searchParams.get('q'));
      return HttpResponse.json({ items: [person()], total: 1 });
    }),
    http.get(`${API}/people/person-1`, () => HttpResponse.json(person())),
    http.get(`${API}/people/person-1/history`, () => HttpResponse.json([])),
  );
  const { user, location } = renderApp('/account/profile');
  await screen.findByRole('button', { name: 'Search' });
  await user.keyboard('{Control>}k{/Control}');
  const field = await screen.findByRole('combobox', { name: 'Search pages, people and cards' });
  await user.type(field, 'audit');
  expect(screen.getByRole('option', { name: /Audit log/ })).toBeInTheDocument();
  expect(screen.queryByRole('option', { name: /Print queue/ })).not.toBeInTheDocument();

  await user.clear(field);
  await user.type(field, 'ada');
  expect(await screen.findByRole('option', { name: /Ada Lovelace/ })).toHaveAttribute('aria-selected', 'true');
  expect(searches).toContain('ada');
  await user.keyboard('{Enter}');
  expect(await screen.findByRole('heading', { name: 'Ada Lovelace' })).toBeInTheDocument();
  expect(location()).toBe('/people/students/person-1');
});
