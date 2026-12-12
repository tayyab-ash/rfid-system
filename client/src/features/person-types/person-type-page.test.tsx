import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { students } from '@/test/people';
import { renderApp } from '@/test/render-app';
import { API, me, server } from '@/test/server';
import type { PersonTypeValues } from './api';

it('edits fields and adds one, without changing existing keys', async () => {
  let saved: PersonTypeValues | undefined;
  server.use(
    http.get(`${API}/auth/me`, () => HttpResponse.json({ ...me, permissions: ['person_type.manage'] })),
    http.get(`${API}/person-types`, () => HttpResponse.json([students])),
    http.put(`${API}/person-types/${students.id}`, async ({ request }) => {
      saved = (await request.json()) as PersonTypeValues;
      return HttpResponse.json(students);
    }),
  );
  const { user, location } = renderApp(`/person-types/${students.id}`);

  const guardian = await screen.findByLabelText('Name of Parent or guardian');
  await user.clear(guardian);
  await user.type(guardian, 'Father name');
  await user.selectOptions(screen.getByLabelText('Use of Parent or guardian'), 'Required');

  await user.click(screen.getByRole('button', { name: 'Add field' }));
  // Renaming the first one must not touch the key its values are stored under
  const [hostel, added] = screen.getAllByRole('group', { name: /^Field/ }).map((group) => within(group));
  await user.clear(hostel.getByLabelText('Name'));
  await user.type(hostel.getByLabelText('Name'), 'Lives in hostel');
  await user.type(added.getByLabelText('Name'), 'Hostel');
  await user.selectOptions(added.getByLabelText('Type'), 'Choice from a list');
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  expect(await screen.findByText('Add at least one choice')).toBeInTheDocument();

  await user.type(added.getByLabelText('Choices'), 'North, South, , North');
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  await waitFor(() => expect(location()).toBe('/person-types'));
  expect(saved?.fields).toContainEqual({
    field: 'guardianName',
    use: 'required',
    label: 'Father name',
    mask: null,
  });
  expect(saved?.customFields).toEqual([
    { key: 'hostel', label: 'Lives in hostel', type: 'yes_no', required: false, options: [] },
    { key: 'hostel_2', label: 'Hostel', type: 'choice', required: false, options: ['North', 'South'] },
  ]);
});
