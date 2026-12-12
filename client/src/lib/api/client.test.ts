import { http, HttpResponse } from 'msw';
import { API, apiError, server } from '@/test/server';
import { api } from './client';

describe('api client', () => {
  it('refreshes once for parallel requests, then repeats them', async () => {
    let isFresh = false;
    let refreshes = 0;
    server.use(
      http.get(`${API}/things`, () => (isFresh ? HttpResponse.json('ok') : apiError(401, 'UNAUTHENTICATED'))),
      http.post(`${API}/auth/refresh`, () => {
        refreshes += 1;
        isFresh = true;
        return new HttpResponse(null, { status: 204 });
      }),
    );

    const results = await Promise.all([api.get('/things'), api.get('/things'), api.get('/things')]);

    expect(results.map((result) => result.data)).toEqual(['ok', 'ok', 'ok']);
    expect(refreshes).toBe(1);
  });

  it('does not loop when the repeated request is refused again', async () => {
    let calls = 0;
    server.use(
      http.get(`${API}/things`, () => {
        calls += 1;
        return apiError(401, 'UNAUTHENTICATED');
      }),
      http.post(`${API}/auth/refresh`, () => new HttpResponse(null, { status: 204 })),
    );
    await expect(api.get('/things')).rejects.toMatchObject({ status: 401 });
    expect(calls).toBe(2);
  });

  it('does not refresh for a wrong password', async () => {
    let refreshes = 0;
    server.use(
      http.post(`${API}/auth/sign-in`, () => apiError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.')),
      http.post(`${API}/auth/refresh`, () => {
        refreshes += 1;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    await expect(api.post('/auth/sign-in')).rejects.toMatchObject({
      code: 'INVALID_CREDENTIALS',
      message: 'Invalid email or password.',
    });
    expect(refreshes).toBe(0);
  });

  it('explains a network failure in plain words', async () => {
    server.use(http.get(`${API}/things`, () => HttpResponse.error()));
    await expect(api.get('/things')).rejects.toMatchObject({ code: 'NETWORK', status: 0 });
  });
});
