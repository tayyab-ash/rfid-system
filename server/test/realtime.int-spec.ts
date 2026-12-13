import { io, Socket } from 'socket.io-client';
import { Browser, cookieFrom, Harness, ORIGIN } from './harness';

const DEPARTMENTS = '/api/v1/departments';

describe('live updates', () => {
  let harness: Harness;
  const sockets: Socket[] = [];

  beforeAll(async () => {
    harness = await Harness.start();
  });
  beforeEach(() => harness.reset());
  afterEach(() => {
    for (const socket of sockets.splice(0)) socket.disconnect();
  });
  afterAll(() => harness.app.close());

  const open = async (
    browser: Browser | null,
    origin = ORIGIN,
  ): Promise<Socket> => {
    let cookie = '';
    if (browser) {
      const response = await browser.post('/api/v1/auth/refresh');
      cookie = `rfid_at=${cookieFrom(response, 'rfid_at')}`;
    }
    const socket = io(await harness.app.getUrl(), {
      path: '/api/v1/socket',
      transports: ['websocket'],
      extraHeaders: { cookie, origin },
      reconnection: false,
      forceNew: true,
    });
    sockets.push(socket);
    return socket;
  };
  const once = <T>(socket: Socket, event: string): Promise<T> =>
    new Promise((resolve) => socket.once(event, resolve));
  const addDepartment = (
    browser: Browser,
    name: string,
    socketId = '',
  ): Promise<unknown> =>
    browser
      .post(DEPARTMENTS)
      .set('X-Socket-Id', socketId)
      .send({ name, code: name, isActive: true })
      .expect(201)
      .then();

  it('refuses strangers and other websites', async () => {
    const error = await once<Error>(await open(null), 'connect_error');
    expect(error.message).toBe('UNAUTHENTICATED');

    const { browser } = await harness.signInWith([]);
    const foreign = await open(browser, 'https://evil.example');
    expect(await once(foreign, 'connect_error')).toBeInstanceOf(Error);
    expect(foreign.connected).toBe(false);
  });

  it('tells others what kind of record changed, but not the one who did it', async () => {
    const editor = await harness.signInWith(['lookup.manage']);
    const viewer = await harness.signInWith([]);
    const own = await open(editor.browser);
    await once(own, 'connect');
    const other = await open(viewer.browser);
    await once(other, 'connect');

    const heard: string[][] = [];
    own.on('changed', (kinds: string[]) => heard.push(kinds));
    const news = once<string[]>(other, 'changed');
    await addDepartment(editor.browser, 'Physics', own.id);
    expect(await news).toEqual(['department']);

    // A refused change is not announced. The next good one proves it: it
    // arrives at both, and nothing came before it.
    await editor.browser
      .post(DEPARTMENTS)
      .send({ name: '', code: '', isActive: true })
      .expect(400);
    const next = once<string[]>(own, 'changed');
    await addDepartment(editor.browser, 'History');
    expect(await next).toEqual(['department']);
    expect(heard).toHaveLength(1);
  });

  it('ends the connection together with the session', async () => {
    const { browser } = await harness.signInWith([]);
    const socket = await open(browser);
    await once(socket, 'connect');
    const reason = once<string>(socket, 'disconnect');
    await browser.post('/api/v1/auth/sign-out').expect(204);
    expect(await reason).toBe('io server disconnect');
  });
});
