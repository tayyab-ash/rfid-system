import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { renderApp } from '@/test/render-app';
import { API, me, server } from '@/test/server';

it('sends only the fields each list has', async () => {
  const bodies: Record<string, unknown> = {};
  server.use(
    http.get(`${API}/auth/me`, () => HttpResponse.json({ ...me, permissions: ['lookup.manage'] })),
    http.get(`${API}/person-types`, () => HttpResponse.json([])),
    http.get(`${API}/departments`, () =>
      HttpResponse.json({ items: [{ id: 'd1', name: 'Computing', code: 'DCI', isActive: true }], total: 1 }),
    ),
    http.get(`${API}/program-levels`, () =>
      HttpResponse.json({ items: [{ id: 'l1', name: 'Bachelor', isActive: true }], total: 1 }),
    ),
    http.get(`${API}/:list`, () => HttpResponse.json({ items: [], total: 0 })),
    http.post(`${API}/:list`, async ({ request, params }) => {
      bodies[String(params.list)] = await request.json();
      return HttpResponse.json({}, { status: 201 });
    }),
  );
  const { user } = renderApp('/academic-sessions');
  await user.click(await screen.findByRole('button', { name: 'Add session' }));
  let form = within(await screen.findByRole('dialog'));
  await user.type(form.getByLabelText('Name'), '2026-2030');
  expect(form.queryByLabelText('Code')).not.toBeInTheDocument();
  await user.click(form.getByRole('button', { name: 'Add session' }));
  expect(await screen.findByText('Added the session')).toBeInTheDocument();
  expect(bodies['academic-sessions']).toEqual({ name: '2026-2030', isActive: true });

  // Programs are added from their department
  await user.click(screen.getByRole('link', { name: 'Departments' }));
  const computing = within(await screen.findByRole('region', { name: 'Computing' }));
  await user.click(computing.getByRole('button', { name: 'Add program' }));
  form = within(await screen.findByRole('dialog'));
  expect(form.getByLabelText('Department')).toHaveValue('d1');
  await user.type(form.getByLabelText('Name'), 'Computer Science');
  await user.type(form.getByLabelText('Code'), 'bscs');
  await user.click(form.getByRole('button', { name: 'Add program' }));
  expect(await form.findByRole('alert')).toHaveTextContent('Choose a level');
  await user.selectOptions(form.getByLabelText('Level'), await form.findByText('Bachelor'));
  await user.click(form.getByRole('button', { name: 'Add program' }));
  expect(await screen.findByText('Added the program')).toBeInTheDocument();
  expect(bodies.programs).toEqual({
    name: 'Computer Science',
    code: 'bscs',
    levelId: 'l1',
    departmentId: 'd1',
    isActive: true,
  });
});
