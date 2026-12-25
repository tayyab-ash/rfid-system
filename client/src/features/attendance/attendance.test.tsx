import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { students } from '@/test/people';
import { renderApp } from '@/test/render-app';
import { API, me, server } from '@/test/server';
import type { AttendanceDayRow, Schedule, ScheduleValues } from './api';

const signIn = (...permissions: string[]) =>
  server.use(
    http.get(`${API}/auth/me`, () => HttpResponse.json({ ...me, permissions })),
    http.get(`${API}/person-types`, () => HttpResponse.json([students])),
    http.get(`${API}/departments`, () => HttpResponse.json({ items: [], total: 0 })),
  );

it('shows who was late on a day, and filters by status', async () => {
  signIn('report.read', 'scan.read');
  const queries: URLSearchParams[] = [];
  const ada: AttendanceDayRow = {
    id: 'person-1',
    typeId: students.id,
    fullName: 'Ada Lovelace',
    identifier: 'CS-01',
    departmentName: null,
    status: 'LATE',
    firstAt: '2026-01-05T04:30:00Z',
  };
  server.use(
    http.get(`${API}/reports/attendance/day`, ({ request }) => {
      queries.push(new URL(request.url).searchParams);
      return HttpResponse.json({
        items: [ada],
        total: 1,
        counts: [
          { status: 'LATE', count: 1 },
          { status: 'PRESENT', count: 1200 },
          { status: 'UNCLEAR', count: 34 },
        ],
      });
    }),
  );
  const { user } = renderApp('/reports?report=attendance&date=2026-01-05');
  const row = within(await screen.findByRole('row', { name: /Ada Lovelace/ }));
  expect(row.getByText('Late')).toBeInTheDocument();
  expect(row.getByRole('link')).toHaveAttribute('href', '/scans?personId=person-1&from=2026-01-05&to=2026-01-05');
  // Those whose arrival was not recorded were present too
  expect(screen.getByText('1,234')).toBeInTheDocument();

  await user.selectOptions(screen.getByRole('combobox', { name: 'Any status' }), 'Absent');
  await vi.waitFor(() => expect(queries.at(-1)?.get('status')).toBe('ABSENT'));
  expect(queries.at(-1)?.get('date')).toBe('2026-01-05');
});

it('adds working hours for a person type', async () => {
  signIn('person_type.manage');
  const saved: Schedule[] = [];
  server.use(
    http.get(`${API}/holidays`, () => HttpResponse.json([])),
    http.get(`${API}/attendance-schedules`, () => HttpResponse.json(saved)),
    http.post(`${API}/attendance-schedules`, async ({ request }) => {
      saved.push({ ...((await request.json()) as ScheduleValues), id: 'schedule-1' });
      return HttpResponse.json(saved[0], { status: 201 });
    }),
  );
  const { user } = renderApp('/attendance-setup');
  await screen.findByText('No working hours yet');
  await user.click(screen.getByRole('button', { name: 'Add working hours' }));
  const panel = within(await screen.findByRole('dialog'));
  await user.click(panel.getByRole('button', { name: 'Add working hours' }));
  expect(await panel.findByText('Choose a person type', { selector: '[role=alert]' })).toBeInTheDocument();

  await user.selectOptions(panel.getByRole('combobox', { name: 'For' }), 'Students');
  await user.click(panel.getByRole('checkbox', { name: 'Friday' }));
  await user.click(panel.getByRole('button', { name: 'Add working hours' }));
  const row = within(await screen.findByRole('row', { name: /Students/ }));
  expect(row.getByText('Mon, Tue, Wed, Thu')).toBeInTheDocument();
  expect(row.getByText('In use')).toBeInTheDocument();
  expect(saved[0]).toMatchObject({ typeId: students.id, startTime: '09:00', graceMinutes: 15 });
});
