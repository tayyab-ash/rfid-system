import { METHOD_METADATA } from '@nestjs/common/constants';
import { DiscoveryService, MetadataScanner, Reflector } from '@nestjs/core';
import { ACCESS } from '../src/common/auth-user';
import { Browser, Harness } from './harness';

const ROLES = '/api/v1/roles';
const USERS = '/api/v1/users';

describe('access control', () => {
  let harness: Harness;

  beforeAll(async () => {
    harness = await Harness.start();
  });
  beforeEach(() => harness.reset());
  afterAll(() => harness.app.close());

  const signInAsSuper = async (): Promise<Browser> => {
    const role = await harness.createRole('all');
    return harness.signIn(await harness.createUser({}, [role]));
  };
  const person = (roleIds: string[], email = 'new@example.com'): object => ({
    email,
    firstName: 'Grace',
    lastName: 'Hopper',
    phone: '',
    roleIds,
  });

  it('has an access rule on every route', () => {
    const scanner = new MetadataScanner();
    const reflector = harness.app.get(Reflector);
    const routes = harness.app
      .get(DiscoveryService)
      .getControllers()
      .flatMap(({ metatype }) => {
        const prototype = (metatype as { prototype: Record<string, object> })
          .prototype;
        return scanner
          .getAllMethodNames(prototype)
          .filter((name) =>
            Reflect.hasMetadata(METHOD_METADATA, prototype[name]),
          )
          .map((name) => ({
            name: `${metatype?.name}.${name}`,
            access: reflector.getAllAndOverride<unknown>(ACCESS, [
              prototype[name] as never,
              metatype as never,
            ]),
          }));
      });
    expect(routes.length).toBeGreaterThan(20);
    expect(routes.filter(({ access }) => !access)).toEqual([]);
  });

  it.each([
    ['get', USERS],
    ['post', USERS],
    ['get', `${USERS}/assignable-roles`],
    ['get', ROLES],
    ['post', ROLES],
    ['post', '/api/v1/departments'],
    ['put', '/api/v1/settings/branding'],
    ['delete', '/api/v1/settings/branding/logo'],
  ] as const)('refuses %s %s without the permission', async (method, path) => {
    const { browser } = await harness.signInWith([]);
    const response = await browser[method](path).send({}).expect(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
  });

  it('applies a changed role on the very next request', async () => {
    const { user, browser } = await harness.signInWith(['user.read']);
    await browser.get(USERS).expect(200);
    await harness.prisma.userRole.deleteMany({ where: { userId: user.id } });
    await browser.get(USERS).expect(403);
  });

  it('tells the client what the user may do', async () => {
    const { browser } = await harness.signInWith(['user.read']);
    const me = await browser.get('/api/v1/auth/me');
    expect(me.body.permissions).toEqual(['user.read']);
    const superMe = await (await signInAsSuper()).get('/api/v1/auth/me');
    expect(superMe.body.permissions).toContain('role.manage');
  });

  it('lets people change their own name and phone, and nothing else', async () => {
    const { user, browser } = await harness.signInWith([]);
    const ME = '/api/v1/auth/me';
    const name = { firstName: ' Grace ', lastName: 'Hopper' };
    const { body } = await browser
      .put(ME)
      .send({ ...name, phone: '' })
      .expect(200);
    expect(body).toMatchObject({
      id: user.id,
      email: user.email,
      firstName: 'Grace',
      phone: null,
    });
    await browser
      .put(ME)
      .send({ ...name, firstName: ' ' })
      .expect(400);
    for (const extra of [{ email: 'x@example.com' }, { roleIds: [] }]) {
      await browser
        .put(ME)
        .send({ ...name, ...extra })
        .expect(400);
    }
  });

  describe('roles', () => {
    it('creates, changes and deletes a role, and records it', async () => {
      const browser = await signInAsSuper();
      const body = {
        name: 'Desk',
        description: '',
        permissions: ['user.read'],
      };
      const created = await browser.post(ROLES).send(body).expect(201);
      const id = created.body.id as string;

      const updated = await browser
        .put(`${ROLES}/${id}`)
        .send({ ...body, permissions: ['role.read'] })
        .expect(200);
      expect(updated.body.permissions).toEqual(['role.read']);

      await browser.delete(`${ROLES}/${id}`).expect(204);
      const log = await harness.prisma.auditLog.findMany({
        where: { entityId: id },
        orderBy: { id: 'asc' },
      });
      expect(log.map(({ action }) => action)).toEqual([
        'role.created',
        'role.updated',
        'role.deleted',
      ]);
      expect(log[1].before).toMatchObject({ permissions: ['user.read'] });
    });

    it('names the field when a role name is taken', async () => {
      const browser = await signInAsSuper();
      const body = { name: 'Desk', description: '', permissions: [] };
      await browser.post(ROLES).send(body).expect(201);
      const response = await browser.post(ROLES).send(body).expect(409);
      expect(response.body.error.fields).toEqual({
        name: ['This is already in use.'],
      });
    });

    it('rejects an unknown permission', async () => {
      const browser = await signInAsSuper();
      await browser
        .post(ROLES)
        .send({ name: 'X', description: '', permissions: ['card.fly'] })
        .expect(400);
    });

    it('does not let someone add or remove a permission they lack', async () => {
      const { user, browser } = await harness.signInWith(['role.manage']);
      const body = { name: 'X', description: '' };
      await browser
        .post(ROLES)
        .send({ ...body, permissions: ['user.manage'] })
        .expect(403);

      // Not through their own role either
      const own = await harness.prisma.userRole.findFirstOrThrow({
        where: { userId: user.id },
      });
      await browser
        .put(`${ROLES}/${own.roleId}`)
        .send({ ...body, permissions: ['role.manage', 'user.manage'] })
        .expect(403);

      const other = await harness.createRole(['user.manage']);
      await browser
        .put(`${ROLES}/${other.id}`)
        .send({ ...body, permissions: [] })
        .expect(403);
    });

    it('protects the full-access role and roles in use', async () => {
      const browser = await signInAsSuper();
      const superRole = await harness.prisma.role.findFirstOrThrow({
        where: { isSuper: true },
      });
      await browser.delete(`${ROLES}/${superRole.id}`).expect(403);

      const used = await harness.createRole([]);
      await harness.createUser({}, [used]);
      await browser.delete(`${ROLES}/${used.id}`).expect(409);
    });
  });

  describe('users', () => {
    it('searches, filters and pages', async () => {
      const { browser } = await harness.signInWith(['user.read']);
      const role = await harness.createRole([]);
      await harness.createUser(
        { firstName: 'Ada', lastName: 'Lovelace', email: 'ada@example.com' },
        [role],
      );
      await harness.createUser({ firstName: 'Alan', isActive: false });
      await harness.createUser({ firstName: 'Grace', passwordHash: null });

      const names = async (query: string): Promise<string[]> => {
        const response = await browser.get(`${USERS}?${query}`).expect(200);
        return (response.body.items as { firstName: string }[]).map(
          ({ firstName }) => firstName,
        );
      };
      expect(await names('q=ADA%20love')).toEqual(['Ada']);
      expect(await names('status=disabled')).toEqual(['Alan']);
      expect(await names('status=invited')).toEqual(['Grace']);
      expect(await names(`roleId=${role.id}`)).toEqual(['Ada']);
      expect(await names('sort=firstName&order=asc&pageSize=2')).toEqual([
        'Ada',
        'Alan',
      ]);
      // Wildcards in the search box are plain text
      expect(await names('q=%25')).toEqual([]);
    });

    it('invites someone, who sets a password and signs in', async () => {
      const browser = await signInAsSuper();
      const role = await harness.createRole(['user.read']);
      const invited = await browser
        .post(USERS)
        .send(person([role.id], 'New@Example.com'))
        .expect(201);
      expect(invited.body).toMatchObject({
        emailSent: true,
        user: { status: 'invited', email: 'new@example.com', phone: null },
      });

      await harness
        .browser()
        .post('/api/v1/auth/set-password')
        .send({
          token: harness.lastLink('new@example.com'),
          password: 'correct horse battery',
        })
        .expect(204);
      const user = await harness.prisma.user.findUniqueOrThrow({
        where: { email: 'new@example.com' },
      });
      await (await harness.signIn(user)).get(USERS).expect(200);
    });

    it('keeps the account and says so when the invite email fails', async () => {
      const browser = await signInAsSuper();
      harness.mailError = new Error('smtp down');
      const response = await browser.post(USERS).send(person([])).expect(201);
      expect(response.body.emailSent).toBe(false);

      harness.mailError = null;
      const id = response.body.user.id as string;
      await browser.post(`${USERS}/${id}/invite`).expect(204);
      expect(harness.lastLink('new@example.com')).toBeTruthy();
    });

    it('does not let someone give a role above their own access', async () => {
      const { browser } = await harness.signInWith(['user.manage']);
      const stronger = await harness.createRole(['role.manage']);
      const superRole = await harness.createRole('all');
      const equal = await harness.createRole(['user.manage']);
      await browser
        .post(USERS)
        .send(person([stronger.id]))
        .expect(403);
      await browser
        .post(USERS)
        .send(person([superRole.id]))
        .expect(403);
      await browser
        .post(USERS)
        .send(person([equal.id]))
        .expect(201);

      const options = await browser.get(`${USERS}/assignable-roles`);
      const ids = (options.body as { id: string }[]).map(({ id }) => id);
      expect(ids).toContain(equal.id);
      expect(ids).not.toContain(stronger.id);
      expect(ids).not.toContain(superRole.id);
    });

    it('does not let someone touch a person with more access', async () => {
      const { browser } = await harness.signInWith([
        'user.manage',
        'user.read',
      ]);
      const superRole = await harness.createRole('all');
      const boss = await harness.createUser({}, [superRole]);
      // Changing the email would let them reset the password and take over
      await browser
        .put(`${USERS}/${boss.id}`)
        .send(person([superRole.id], 'mine@example.com'))
        .expect(403);
      await browser
        .put(`${USERS}/${boss.id}/active`)
        .send({ isActive: false })
        .expect(403);
      const list = await browser.get(`${USERS}?q=${boss.email}`);
      expect(list.body.items[0].canManage).toBe(false);
    });

    it('does not let people change their own roles or disable themselves', async () => {
      const { user, browser } = await harness.signInWith(['user.manage']);
      await browser.put(`${USERS}/${user.id}`).send(person([])).expect(403);
      await browser
        .put(`${USERS}/${user.id}/active`)
        .send({ isActive: false })
        .expect(403);
    });

    it('signs a disabled person out at once', async () => {
      const browser = await signInAsSuper();
      const target = await harness.signInWith([]);
      await browser
        .put(`${USERS}/${target.user.id}/active`)
        .send({ isActive: false })
        .expect(200);
      await target.browser.get('/api/v1/auth/me').expect(401);
      const sessions = await harness.prisma.authSession.count({
        where: { userId: target.user.id, revokedAt: null },
      });
      expect(sessions).toBe(0);
    });

    it('keeps one super admin when two disable each other at once', async () => {
      const role = await harness.createRole('all');
      const [a, b] = [
        await harness.createUser({}, [role]),
        await harness.createUser({}, [role]),
      ];
      const [browserA, browserB] = [
        await harness.signIn(a),
        await harness.signIn(b),
      ];
      await Promise.all([
        browserA.put(`${USERS}/${b.id}/active`).send({ isActive: false }),
        browserB.put(`${USERS}/${a.id}/active`).send({ isActive: false }),
      ]);
      const left = await harness.prisma.user.count({
        where: { isActive: true },
      });
      expect(left).toBe(1);
    });

    it('cancels an open invite link when the email changes', async () => {
      const browser = await signInAsSuper();
      const invited = await browser.post(USERS).send(person([]));
      const token = harness.lastLink('new@example.com');
      await browser
        .put(`${USERS}/${invited.body.user.id}`)
        .send(person([], 'right@example.com'))
        .expect(200);
      await harness
        .browser()
        .post('/api/v1/auth/set-password')
        .send({ token, password: 'correct horse battery' })
        .expect(400);
    });
  });
});
