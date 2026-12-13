import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { renderApp } from '@/test/render-app';
import { API, apiError, me, server } from '@/test/server';
import type { Design } from './api';

it('imports a design, shows what was left out, and survives a failed preview', async () => {
  const designs: Design[] = [];
  server.use(
    http.get(`${API}/auth/me`, () => HttpResponse.json({ ...me, permissions: ['design.manage'] })),
    http.get(`${API}/designs`, () => HttpResponse.json(designs)),
    http.get(`${API}/designs/placeholders`, () =>
      HttpResponse.json([{ title: 'Person', kinds: ['CARD'], items: [{ name: 'fullName', label: 'Full name' }] }]),
    ),
    http.get(`${API}/designs/design-1/preview`, () => apiError(503, 'PDF_FAILED', 'Check that Gotenberg is running.')),
    http.post(`${API}/designs`, () => {
      designs.push({
        id: 'design-1',
        name: 'Blue card',
        kind: 'CARD',
        widthMm: 54,
        heightMm: 85.6,
        canvasWidth: 638,
        pageCount: 2,
        warnings: ['Scripts were removed'],
        usedBy: [],
        updatedAt: '2026-01-01T00:00:00Z',
      });
      return HttpResponse.json(designs[0], { status: 201 });
    }),
  );
  const { user } = renderApp('/designs');
  expect(await screen.findByText('No designs yet')).toBeInTheDocument();
  expect(await screen.findByText('{{fullName}}')).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Import design' }));
  const form = within(await screen.findByRole('dialog', { name: 'Import a design' }));
  await user.click(form.getByRole('button', { name: 'Import design' }));
  expect(await form.findByText('Choose a file')).toBeInTheDocument();

  const file = new File(['<p>{{fullName}}</p>'], 'Blue card.html', { type: 'text/html' });
  await user.upload(form.getByTestId('file-input'), file);
  expect(form.getByLabelText('Name')).toHaveValue('Blue card');
  await user.click(form.getByRole('button', { name: 'Import design' }));

  const item = within(await screen.findByRole('article', { name: 'Blue card' }));
  expect(item.getByText('Scripts were removed')).toBeInTheDocument();
  expect(item.getByText('Card, 54 × 85.6 mm, 2 pages')).toBeInTheDocument();
  expect(await item.findByText('Check that Gotenberg is running.')).toBeInTheDocument();
});

it('takes HTML that is typed in, without a file', async () => {
  let uploads = 0;
  server.use(
    http.get(`${API}/auth/me`, () => HttpResponse.json({ ...me, permissions: ['design.manage'] })),
    http.get(`${API}/designs`, () => HttpResponse.json([])),
    http.get(`${API}/designs/placeholders`, () => HttpResponse.json([])),
    http.post(`${API}/designs`, () => {
      uploads += 1;
      return apiError(400, 'BAD_REQUEST', 'This design has nothing to print.');
    }),
  );
  const { user } = renderApp('/designs');
  await user.click(await screen.findByRole('button', { name: 'Import design' }));
  const form = within(await screen.findByRole('dialog', { name: 'Import a design' }));
  await user.click(form.getByRole('button', { name: 'Write HTML' }));
  await user.type(form.getByLabelText('Name'), 'My card');
  await user.click(form.getByRole('button', { name: 'Import design' }));
  expect(await form.findByText('Write or paste the HTML')).toBeInTheDocument();
  expect(uploads).toBe(0);

  await user.click(form.getByRole('button', { name: 'Start from an example' }));
  expect((form.getByLabelText('HTML') as HTMLTextAreaElement).value).toContain('{{fullName}}');
  await user.click(form.getByRole('button', { name: 'Import design' }));
  // What the API says about the design is shown, and nothing typed is lost
  expect(await form.findByText('This design has nothing to print.')).toBeInTheDocument();
  expect((form.getByLabelText('HTML') as HTMLTextAreaElement).value).toContain('{{fullName}}');
});
