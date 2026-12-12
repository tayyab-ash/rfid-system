import request from 'supertest';
import type { User } from '../generated/prisma/client';
import { cookieFrom, Harness, ORIGIN, PASSWORD } from './harness';

const AUTH = '/api/v1/auth';

describe('auth', () => {
  let harness: Harness;
  let user: User;

  beforeAll(async () => {
    harness = await Harness.start();
  });
  beforeEach(async () => {
    await harness.reset();
    user = await harness.createUser();
  });
  afterAll(() => harness.app.close());

  const credentials = (): { email: string; password: string } => ({
    email: user.email,
    password: PASSWORD,
  });
  /** Moves time forward for rate limits that are measured from stored rows. */
  const ageCodes = (): Promise<number> =>
    harness.prisma
      .$executeRaw`UPDATE otp_challenges SET created_at = created_at - interval '31 seconds'`;
  const auditActions = async (): Promise<string[]> =>
    (await harness.prisma.auditLog.findMany({ orderBy: { id: 'asc' } })).map(
      (entry) => entry.action,
    );

  describe('signing in', () => {
    it('completes password + code and opens a session', async () => {
      const browser = await harness.signIn(user);
      const me = await browser.get(`${AUTH}/me`).expect(200);

      expect(me.body).toMatchObject({ id: user.id, email: user.email });
      expect(me.body).not.toHaveProperty('passwordHash');
      expect(me.body.lastLoginAt).not.toBeNull();
      expect(await auditActions()).toEqual(['auth.signed_in']);
    });

    it('never puts a token in a response body, and sets HttpOnly cookies', async () => {
      const browser = harness.browser();
      const first = await browser.post(`${AUTH}/sign-in`).send(credentials());
      const second = await browser
        .post(`${AUTH}/verify-otp`)
        .send({ otp: harness.lastCode() });

      expect(Object.keys(first.body as object).sort()).toEqual([
        'destination',
        'expiresAt',
        'resendAt',
      ]);
      expect(second.body).toEqual({});
      for (const response of [first, second]) {
        for (const cookie of response.headers[
          'set-cookie'
        ] as unknown as string[]) {
          expect(cookie).toMatch(/HttpOnly/);
          expect(cookie).toMatch(/SameSite=Lax/);
        }
      }
    });

    it('accepts the email in any letter case', () =>
      harness
        .browser()
        .post(`${AUTH}/sign-in`)
        .send({ ...credentials(), email: user.email.toUpperCase() })
        .expect(200));

    it('gives the same answer for an unknown email, wrong password and disabled user', async () => {
      const disabled = await harness.createUser({ isActive: false });
      const attempts = [
        { email: 'nobody@example.com', password: PASSWORD },
        { email: user.email, password: 'wrong' },
        { email: disabled.email, password: PASSWORD },
      ];
      for (const attempt of attempts) {
        const response = await harness
          .browser()
          .post(`${AUTH}/sign-in`)
          .send(attempt)
          .expect(401);
        expect(response.body.error).toMatchObject({
          code: 'INVALID_CREDENTIALS',
          message: 'Invalid email or password.',
        });
      }
      expect(harness.sentMail).toHaveLength(0);
    });

    it('reports invalid fields by name', async () => {
      const response = await harness
        .browser()
        .post(`${AUTH}/sign-in`)
        .send({ email: 'nope', password: '' })
        .expect(400);
      expect(response.body.error).toMatchObject({
        code: 'VALIDATION_FAILED',
        fields: {
          email: ['Enter a valid email address'],
          password: ['Enter your password'],
        },
      });
      expect(response.body.error.requestId).toBe(
        response.headers['x-request-id'],
      );
    });
  });

  describe('one-time codes', () => {
    it('stops accepting a code after five wrong guesses', async () => {
      const browser = harness.browser();
      await browser.post(`${AUTH}/sign-in`).send(credentials());
      const correct = harness.lastCode();
      const wrong = correct === '000000' ? '111111' : '000000';
      for (let guess = 0; guess < 5; guess += 1) {
        const response = await browser
          .post(`${AUTH}/verify-otp`)
          .send({ otp: wrong })
          .expect(401);
        expect(response.body.error.code).toBe('OTP_INVALID');
      }
      const locked = await browser
        .post(`${AUTH}/verify-otp`)
        .send({ otp: correct })
        .expect(401);
      expect(locked.body.error.code).toBe('OTP_EXPIRED');
    });

    it('opens only one session when a code is submitted twice at once', async () => {
      const response = await harness
        .browser()
        .post(`${AUTH}/sign-in`)
        .send(credentials());
      const otpCookie = cookieFrom(response, 'rfid_ot');
      const otp = harness.lastCode();
      const submit = (): request.Test =>
        request(harness.app.getHttpServer())
          .post(`${AUTH}/verify-otp`)
          .set('Origin', ORIGIN)
          .set('Cookie', `rfid_ot=${otpCookie}`)
          .send({ otp });
      const results = await Promise.all([submit(), submit(), submit()]);

      expect(results.map((result) => result.status).sort()).toEqual([
        204, 401, 401,
      ]);
      expect(await harness.prisma.authSession.count()).toBe(1);
    });

    it('rejects an expired code', async () => {
      const browser = harness.browser();
      await browser.post(`${AUTH}/sign-in`).send(credentials());
      await harness.prisma.otpChallenge.updateMany({
        data: { expiresAt: new Date(Date.now() - 1000) },
      });
      await browser
        .post(`${AUTH}/verify-otp`)
        .send({ otp: harness.lastCode() })
        .expect(401);
    });

    it('resends after the delay, and only the newest code works', async () => {
      const browser = harness.browser();
      await browser.post(`${AUTH}/sign-in`).send(credentials());
      const firstCode = harness.lastCode();
      await browser.post(`${AUTH}/resend-otp`).expect(429);

      await ageCodes();
      await browser.post(`${AUTH}/resend-otp`).expect(200);
      const secondCode = harness.lastCode();
      if (firstCode !== secondCode) {
        await browser
          .post(`${AUTH}/verify-otp`)
          .send({ otp: firstCode })
          .expect(401);
      }
      await browser
        .post(`${AUTH}/verify-otp`)
        .send({ otp: secondCode })
        .expect(204);
    });

    it('allows at most five unused codes in 15 minutes', async () => {
      for (let sent = 0; sent < 5; sent += 1) {
        await harness
          .browser()
          .post(`${AUTH}/sign-in`)
          .send(credentials())
          .expect(200);
        await ageCodes();
      }
      await harness
        .browser()
        .post(`${AUTH}/sign-in`)
        .send(credentials())
        .expect(429);
    });

    it('lets the user retry straight away when the email fails', async () => {
      harness.mailError = new Error('smtp down');
      const failed = await harness
        .browser()
        .post(`${AUTH}/sign-in`)
        .send(credentials())
        .expect(500);
      expect(JSON.stringify(failed.body)).not.toContain('smtp down');

      harness.mailError = null;
      await harness.signIn(user);
    });
  });

  describe('refreshing', () => {
    const refreshWith = (token: string | undefined): request.Test =>
      request(harness.app.getHttpServer())
        .post(`${AUTH}/refresh`)
        .set('Origin', ORIGIN)
        .set('Cookie', `rfid_rt=${token}`);

    async function signInForToken(): Promise<string | undefined> {
      const browser = harness.browser();
      await browser.post(`${AUTH}/sign-in`).send(credentials());
      const response = await browser
        .post(`${AUTH}/verify-otp`)
        .send({ otp: harness.lastCode() });
      return cookieFrom(response, 'rfid_rt');
    }

    it('rotates the refresh token', async () => {
      const first = await signInForToken();
      const response = await refreshWith(first).expect(204);
      const second = cookieFrom(response, 'rfid_rt');
      expect(second).toBeDefined();
      expect(second).not.toBe(first);
      await refreshWith(second).expect(204);
    });

    it('lets parallel tabs refresh together without signing out', async () => {
      const token = await signInForToken();
      const results = await Promise.all([
        refreshWith(token),
        refreshWith(token),
        refreshWith(token),
      ]);
      expect(results.map((result) => result.status)).toEqual([204, 204, 204]);
      const rotated = results.filter((r) => cookieFrom(r, 'rfid_rt'));
      expect(rotated).toHaveLength(1);
      expect(results.every((r) => cookieFrom(r, 'rfid_at'))).toBe(true);
    });

    it('ends the session when an old token is replayed later', async () => {
      const first = await signInForToken();
      const second = cookieFrom(await refreshWith(first), 'rfid_rt');
      await harness.prisma
        .$executeRaw`UPDATE auth_sessions SET rotated_at = rotated_at - interval '1 minute'`;

      await refreshWith(first).expect(401);
      await refreshWith(second).expect(401);
      expect(await auditActions()).toContain('auth.refresh_token_reused');
    });

    it('does not accept an access token as a refresh token', async () => {
      const browser = harness.browser();
      await browser.post(`${AUTH}/sign-in`).send(credentials());
      const response = await browser
        .post(`${AUTH}/verify-otp`)
        .send({ otp: harness.lastCode() });
      await refreshWith(cookieFrom(response, 'rfid_at')).expect(401);
    });
  });

  describe('sessions', () => {
    it('requires a session', async () => {
      const response = await harness.browser().get(`${AUTH}/me`).expect(401);
      expect(response.body.error.code).toBe('UNAUTHENTICATED');
    });

    it('signs out at once', async () => {
      const browser = await harness.signIn(user);
      await browser.post(`${AUTH}/sign-out`).expect(204);
      await browser.get(`${AUTH}/me`).expect(401);
    });

    it('cuts off a disabled user on their next request', async () => {
      const browser = await harness.signIn(user);
      await harness.prisma.user.update({
        where: { id: user.id },
        data: { isActive: false },
      });
      await browser.get(`${AUTH}/me`).expect(401);
      await browser.post(`${AUTH}/refresh`).expect(401);
    });

    it('lists own sessions by page and revokes another device', async () => {
      const laptop = await harness.signIn(user);
      const phone = await harness.signIn(user);
      const stranger = await harness.createUser();
      await harness.signIn(stranger);

      const list = await laptop
        .get(`${AUTH}/sessions?pageSize=1&sort=createdAt&order=desc`)
        .expect(200);
      expect(list.body.total).toBe(2);
      expect(list.body.items).toHaveLength(1);
      expect(list.body.items[0]).toMatchObject({
        isCurrent: false,
        userAgent: 'jest',
      });

      const phoneId = list.body.items[0].id as string;
      await laptop.delete(`${AUTH}/sessions/${phoneId}`).expect(204);
      await phone.get(`${AUTH}/me`).expect(401);
      await laptop.get(`${AUTH}/me`).expect(200);
    });

    it("cannot revoke someone else's session", async () => {
      const browser = await harness.signIn(user);
      const stranger = await harness.createUser();
      await harness.signIn(stranger);
      const target = await harness.prisma.authSession.findFirstOrThrow({
        where: { userId: stranger.id },
      });
      await browser.delete(`${AUTH}/sessions/${target.id}`).expect(404);
    });
  });

  describe('request protection', () => {
    it('blocks writes from another site', async () => {
      const browser = await harness.signIn(user);
      const response = await browser
        .post(`${AUTH}/sign-out`)
        .set('Origin', 'https://evil.example')
        .expect(403);
      expect(response.body.error.code).toBe('ORIGIN_NOT_ALLOWED');
      await browser.get(`${AUTH}/me`).expect(200);
    });

    it('blocks a cookie-carrying write that has no Origin', () =>
      request(harness.app.getHttpServer())
        .post(`${AUTH}/sign-out`)
        .set('Cookie', 'rfid_rt=anything')
        .expect(403));

    it('answers unknown routes and broken JSON in the standard shape', async () => {
      const missing = await harness.browser().get('/api/v1/nope').expect(404);
      expect(missing.body.error.code).toBe('NOT_FOUND');
      const broken = await harness
        .browser()
        .post(`${AUTH}/sign-in`)
        .set('Content-Type', 'application/json')
        .send('{"email":')
        .expect(400);
      expect(broken.body.error.code).toBe('BAD_REQUEST');
    });

    it('limits guesses at one account', async () => {
      const email = 'target@example.com';
      const statuses: number[] = [];
      for (let attempt = 0; attempt < 21; attempt += 1) {
        const response = await harness
          .browser()
          .post(`${AUTH}/sign-in`)
          .send({ email, password: 'guess' });
        statuses.push(response.status);
      }
      expect(statuses.slice(0, 20)).toEqual(Array(20).fill(401));
      expect(statuses[20]).toBe(429);
    });
  });

  it('reports health without a session', () =>
    request(harness.app.getHttpServer())
      .get('/api/v1/health')
      .expect(200, { status: 'ok' }));
});
