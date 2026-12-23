import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { students } from '@/test/people';
import { renderApp } from '@/test/render-app';
import { API, me, server } from '@/test/server';
import type { PhotoSubmission } from './api';

const submission: PhotoSubmission = {
  person: {
    id: 'person-1',
    typeId: students.id,
    fullName: 'Ada Lovelace',
    identifier: 'CS-01',
    departmentName: null,
    photoVersion: null,
  },
  typeName: 'Student',
  version: 'version-1',
  createdAt: '2026-01-01T00:00:00Z',
};

it('refuses a photo with a reason, naming the version that was seen', async () => {
  // jsdom has no object URLs
  URL.createObjectURL = () => 'blob:photo';
  URL.revokeObjectURL = () => {};
  let items = [submission];
  let refused: unknown;
  server.use(
    http.get(`${API}/auth/me`, () => HttpResponse.json({ ...me, permissions: ['person.manage'] })),
    http.get(`${API}/person-types`, () => HttpResponse.json([{ ...students, hasPortal: true }])),
    http.get(`${API}/photo-submissions`, () => HttpResponse.json({ items, total: items.length })),
    http.get(`${API}/photo-submissions/person-1/photo`, () => new HttpResponse(new Blob(['photo']))),
    http.post(`${API}/photo-submissions/person-1/refuse`, async ({ request }) => {
      refused = await request.json();
      items = [];
      return new HttpResponse(null, { status: 204 });
    }),
  );
  const { user } = renderApp('/photo-approvals');
  const approve = await screen.findByRole('button', { name: 'Approve the photo of Ada Lovelace' });
  await waitFor(() => expect(approve).toBeEnabled());
  await user.click(screen.getByRole('button', { name: 'Refuse the photo of Ada Lovelace' }));
  const dialog = within(await screen.findByRole('alertdialog'));
  await user.type(dialog.getByLabelText('What is wrong with it?'), 'Too dark');
  await user.click(dialog.getByRole('button', { name: 'Refuse photo' }));
  expect(await screen.findByText('No photos are waiting')).toBeInTheDocument();
  expect(refused).toEqual({ version: 'version-1', reason: 'Too dark' });
});
