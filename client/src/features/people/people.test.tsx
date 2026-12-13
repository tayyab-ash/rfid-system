import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { employees, person, students } from '@/test/people';
import { renderApp } from '@/test/render-app';
import { API, me, server } from '@/test/server';

function useFakePeople(permissions: string[]) {
  const sent: { created?: unknown; blocked?: unknown } = {};
  server.use(
    http.get(`${API}/auth/me`, () => HttpResponse.json({ ...me, permissions })),
    http.get(`${API}/person-types`, () => HttpResponse.json([students, employees])),
    http.get(`${API}/people`, () =>
      HttpResponse.json({
        items: [person(), person({ id: 'person-2', fullName: 'Alan Turing', state: 'blocked' })],
        total: 2,
      }),
    ),
    http.get(`${API}/people/person-1`, () => HttpResponse.json(person())),
    http.get(`${API}/people/person-1/history`, () =>
      HttpResponse.json([
        {
          id: '1',
          action: 'person.updated',
          actorName: 'Grace Hopper',
          changedFields: ['identifier', 'departmentId', 'departmentName'],
          createdAt: '2026-01-01T00:00:00Z',
        },
      ]),
    ),
    http.post(`${API}/people`, async ({ request }) => {
      sent.created = await request.json();
      return HttpResponse.json(person(), { status: 201 });
    }),
    http.post(`${API}/people/blocked`, async ({ request }) => {
      sent.blocked = await request.json();
      return HttpResponse.json({ changed: 2 });
    }),
  );
  return sent;
}

describe('people', () => {
  it('only shows the person types a role is limited to', async () => {
    useFakePeople([`person.read:${students.id}`]);
    renderApp('/people/employees');
    expect(await screen.findByText("You don't have access to this page")).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Students' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Employees' })).not.toBeInTheDocument();
  });

  it('builds the table and form from the person type', async () => {
    const sent = useFakePeople(['person.read', 'person.manage']);
    const { user, location } = renderApp('/people/students');
    expect(await screen.findByRole('columnheader', { name: 'CMS No' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Hostel' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Add student' }));
    const form = within(await screen.findByRole('dialog', { name: 'Add a student' }));
    expect(form.queryByLabelText(/Guardian/)).not.toBeInTheDocument();
    await user.type(form.getByLabelText('Full name'), 'Ada Lovelace');
    await user.click(form.getByRole('button', { name: 'Add student' }));
    expect(await form.findByText('CMS No is required')).toBeInTheDocument();

    await user.type(form.getByLabelText('CMS No'), 'cs-01');
    await user.selectOptions(form.getByLabelText('Hostel (optional)'), 'Yes');
    await user.click(form.getByRole('button', { name: 'Add student' }));
    await waitFor(() => expect(location()).toBe('/people/students/person-1'));
    expect(sent.created).toEqual({
      typeId: students.id,
      fullName: 'Ada Lovelace',
      identifier: 'cs-01',
      validTill: null,
      customFields: { hostel: 'yes' },
    });
  });

  it('checks names and the national ID while filling in the form', async () => {
    useFakePeople(['person.read', 'person.manage']);
    const cnic = {
      field: 'nationalId',
      use: 'optional',
      label: 'CNIC/National ID',
      mask: '#####-#######-#',
    } as const;
    server.use(
      http.get(`${API}/person-types`, () => HttpResponse.json([{ ...students, fields: [...students.fields, cnic] }])),
    );
    const { user } = renderApp('/people/students');
    await user.click(await screen.findByRole('button', { name: 'Add student' }));
    const form = within(await screen.findByRole('dialog'));

    const name = form.getByLabelText('Full name');
    await user.type(name, '24234k234');
    const id = form.getByLabelText('CNIC/National ID (optional)');
    await user.type(id, '24234234234242342');
    expect(await form.findByText('Use only letters and spaces')).toBeInTheDocument();
    await user.tab();
    expect(await form.findByText('Enter 13 digits, like 00000-0000000-0')).toBeInTheDocument();

    await user.clear(name);
    await user.type(name, 'Ayesha Khan');
    await user.clear(id);
    await user.type(id, '3520212345671');
    expect(id).toHaveValue('35202-1234567-1');
    expect(form.queryByText('Use only letters and spaces')).not.toBeInTheDocument();
    expect(form.queryByText(/Enter 13 digits/)).not.toBeInTheDocument();
  });

  it('shows an API problem under the right custom field', async () => {
    useFakePeople(['person.read', 'person.manage']);
    server.use(
      http.post(`${API}/people`, () =>
        HttpResponse.json(
          {
            error: {
              code: 'VALIDATION_FAILED',
              message: 'Some fields need your attention.',
              fields: { 'customFields.hostel': ['Use yes or no'] },
            },
          },
          { status: 400 },
        ),
      ),
    );
    const { user } = renderApp('/people/students');
    await user.click(await screen.findByRole('button', { name: 'Add student' }));
    const form = within(await screen.findByRole('dialog'));
    await user.type(form.getByLabelText('Full name'), 'Ada');
    await user.type(form.getByLabelText('CMS No'), '1');
    await user.click(form.getByRole('button', { name: 'Add student' }));
    expect(await form.findByText('Use yes or no')).toBeInTheDocument();
    expect(form.queryByText('Some fields need your attention.')).not.toBeInTheDocument();
  });

  it('blocks a selection with a reason, then clears the selection', async () => {
    const sent = useFakePeople(['person.read', 'person.block']);
    const { user } = renderApp('/people/students');
    expect(await screen.findByText('Alan Turing')).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Select all on this page' }));
    expect(screen.getByText('2 selected')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Block' }));

    const dialog = within(await screen.findByRole('alertdialog', { name: 'Block 2 people?' }));
    await user.type(dialog.getByLabelText('Reason (optional)'), 'Fees unpaid');
    await user.click(dialog.getByRole('button', { name: 'Block' }));
    expect(await screen.findByText('2 people blocked')).toBeInTheDocument();
    expect(sent.blocked).toEqual({ ids: ['person-1', 'person-2'], blocked: true, reason: 'Fees unpaid' });
    expect(screen.queryByText('2 selected')).not.toBeInTheDocument();
  });

  it('opens a profile from anywhere on the row, except its checkbox', async () => {
    useFakePeople(['person.read', 'person.block']);
    const { user, location } = renderApp('/people/students');
    const row = within(await screen.findByRole('row', { name: /Ada Lovelace/ }));
    await user.click(row.getByRole('checkbox'));
    expect(screen.getByText('1 selected')).toBeInTheDocument();
    expect(location()).toBe('/people/students');
    await user.click(row.getByText('Active'));
    await waitFor(() => expect(location()).toBe('/people/students/person-1'));
  });

  it('shows a profile in the words of its type, with history', async () => {
    useFakePeople([`person.read:${students.id}`]);
    renderApp('/people/students/person-1');
    expect(await screen.findByRole('heading', { name: 'Ada Lovelace' })).toBeInTheDocument();
    const details = within(screen.getByRole('region', { name: 'Details' }));
    expect(details.getByText('CS-01')).toBeInTheDocument();
    expect(details.getByText('Yes')).toBeInTheDocument();
    // "CMS No" once, and the department once although it is stored as id and name
    expect(await screen.findByText('CMS No, Department')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
  });
});
