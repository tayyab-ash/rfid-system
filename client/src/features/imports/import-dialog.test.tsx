import { act, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { students } from '@/test/people';
import { renderApp } from '@/test/render-app';
import { API, apiError, me, server } from '@/test/server';
import { receive } from '@/test/socket';
import type { ImportJob } from './api';

const job = (changes: Partial<ImportJob> = {}): ImportJob => ({
  id: 'job-1',
  typeId: students.id,
  fileName: 'students.csv',
  status: 'preview',
  counts: { ready: 2, invalid: 1, imported: 0, skipped: 0, photos: 0 },
  ignoredColumns: ['Shoe size'],
  createdAt: '2026-01-01T00:00:00Z',
  finishedAt: null,
  ...changes,
});

const csv = new File(['cms_no,name'], 'students.csv', { type: 'text/csv' });

beforeEach(() =>
  server.use(
    http.get(`${API}/auth/me`, () =>
      HttpResponse.json({ ...me, permissions: [`person.import:${students.id}`, `person.read:${students.id}`] }),
    ),
    http.get(`${API}/person-types`, () => HttpResponse.json([students])),
    http.get(`${API}/people`, () => HttpResponse.json({ items: [], total: 0 })),
    http.get(`${API}/imports/job-1/rows`, () =>
      HttpResponse.json({
        items: [
          {
            rowNumber: 3,
            state: 'invalid',
            fullName: 'Alan',
            identifier: '',
            hasPhoto: false,
            problems: ['CMS No is required'],
          },
        ],
        total: 1,
      }),
    ),
  ),
);

describe('importing people', () => {
  it('previews a file, saves it and follows the progress', async () => {
    server.use(
      http.post(`${API}/imports`, () => HttpResponse.json(job(), { status: 201 })),
      http.post(`${API}/imports/job-1/start`, () => HttpResponse.json(job({ status: 'running' }))),
      http.get(`${API}/imports/job-1`, () =>
        HttpResponse.json(
          job({ status: 'done', counts: { ready: 0, invalid: 1, imported: 2, skipped: 0, photos: 0 } }),
        ),
      ),
    );
    const { user, location } = renderApp('/people/students');
    await user.click(await screen.findByRole('button', { name: 'Import' }));
    await user.upload(await screen.findByTestId('file-input'), csv);

    expect(await screen.findByRole('heading', { name: '2 people ready to import' })).toBeInTheDocument();
    expect(location()).toContain('import=job-1');
    expect(await screen.findByText('CMS No is required')).toBeInTheDocument();
    expect(screen.getByText(/left out: Shoe size/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Import 2 people' }));
    expect(await screen.findByRole('progressbar')).toBeInTheDocument();
    act(() => receive('changed', ['import']));
    expect(await screen.findByRole('heading', { name: '2 people imported' }, { timeout: 3000 })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(location()).toBe('/people/students'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('explains why a file cannot be used and lets the user try again', async () => {
    server.use(http.post(`${API}/imports`, () => apiError(400, 'BAD_REQUEST', 'These columns are missing: CMS No.')));
    const { user } = renderApp('/people/students');
    await user.click(await screen.findByRole('button', { name: 'Import' }));
    await user.upload(await screen.findByTestId('file-input'), csv);
    expect(await screen.findByText('These columns are missing: CMS No.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Choose file' })).toBeEnabled();
  });
});
