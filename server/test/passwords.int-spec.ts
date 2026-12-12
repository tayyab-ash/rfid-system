import type { User } from '../generated/prisma/client';
import { Harness, PASSWORD } from './harness';

const AUTH = '/api/v1/auth';
const NEW_PASSWORD = 'a much better password';

describe('passwords', () => {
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

  /** The email goes out after the response, so wait for it briefly. */
  const settle = (): Promise<void> =>
    new Promise((resolve) => setTimeout(resolve, 150));
  const requestReset = async (email: string): Promise<void> => {
    await harness
      .browser()
      .post(`${AUTH}/forgot-password`)
      .send({ email })
      .expect(204);
    await settle();
  };
  const setPassword = (
    token: string,
    password = NEW_PASSWORD,
  ): ReturnType<ReturnType<Harness['browser']>['post']> =>
    harness.browser().post(`${AUTH}/set-password`).send({ token, password });
  const trySignIn = async (password: string): Promise<number> =>
    (
      await harness
        .browser()
        .post(`${AUTH}/sign-in`)
        .send({ email: user.email, password })
    ).status;

  it('resets a forgotten password and ends every session', async () => {
    const oldBrowser = await harness.signIn(user);
    await requestReset(user.email);
    await setPassword(harness.lastLink(user.email)).expect(204);

    await oldBrowser.get(`${AUTH}/me`).expect(401);
    expect(await trySignIn(PASSWORD)).toBe(401);
    expect(await trySignIn(NEW_PASSWORD)).toBe(200);
  });

  it('gives the same answer for an unknown or disabled account', async () => {
    const disabled = await harness.createUser({ isActive: false });
    await requestReset('nobody@example.com');
    await requestReset(disabled.email);
    expect(harness.sentMail).toHaveLength(0);
  });

  it('sends at most one link a minute', async () => {
    await requestReset(user.email);
    await requestReset(user.email);
    expect(harness.sentMail).toHaveLength(1);
  });

  it('accepts a link once, even when used twice at the same moment', async () => {
    await requestReset(user.email);
    const token = harness.lastLink(user.email);
    const results = await Promise.all([setPassword(token), setPassword(token)]);
    expect(results.map(({ status }) => status).sort()).toEqual([204, 400]);
  });

  it('rejects an expired or invented link, and a weak password', async () => {
    await requestReset(user.email);
    const token = harness.lastLink(user.email);
    const weak = await setPassword(token, 'short').expect(400);
    expect(weak.body.error.fields.password).toBeDefined();

    await setPassword('invented').expect(400);
    await harness.prisma.passwordLink.updateMany({
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const expired = await setPassword(token).expect(400);
    expect(expired.body.error.code).toBe('LINK_EXPIRED');
  });

  it('never stores the token itself', async () => {
    await requestReset(user.email);
    const link = await harness.prisma.passwordLink.findFirstOrThrow();
    expect(link.tokenHash).not.toBe(harness.lastLink(user.email));
  });

  it('changes a password, keeping this session and ending the others', async () => {
    const laptop = await harness.signIn(user);
    const phone = await harness.signIn(user);
    const change = (currentPassword: string): ReturnType<typeof laptop.post> =>
      laptop
        .post(`${AUTH}/change-password`)
        .send({ currentPassword, newPassword: NEW_PASSWORD });

    const wrong = await change('wrong').expect(400);
    expect(wrong.body.error.fields.currentPassword).toBeDefined();

    await change(PASSWORD).expect(204);
    await laptop.get(`${AUTH}/me`).expect(200);
    await phone.get(`${AUTH}/me`).expect(401);
  });
});
