import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import type { PersonType } from '../generated/prisma/client';
import { Browser, Harness } from './harness';

const PEOPLE = '/api/v1/people';
const TYPES = '/api/v1/person-types';
const ALL = [
  'person.read',
  'person.manage',
  'person.block',
  'person.delete',
] as const;

describe('people', () => {
  let harness: Harness;
  let browser: Browser;
  let students: PersonType;
  let staff: PersonType;

  beforeAll(async () => {
    harness = await Harness.start();
  });
  beforeEach(async () => {
    await harness.reset();
    students = await harness.createPersonType();
    staff = await harness.createPersonType();
    ({ browser } = await harness.signInWith([...ALL]));
  });
  afterAll(() => harness.app.close());

  const add = async (
    data: object = {},
    by = browser,
  ): Promise<Record<string, unknown> & { id: string }> => {
    const response = await by
      .post(PEOPLE)
      .send({
        typeId: students.id,
        fullName: 'Ada Lovelace',
        identifier: 'CS-01',
        ...data,
      })
      .expect(201);
    return response.body as { id: string };
  };
  const names = async (query: string, by = browser): Promise<string[]> => {
    const response = await by
      .get(`${PEOPLE}?sort=fullName&order=asc&${query}`)
      .expect(200);
    return (response.body.items as { fullName: string }[]).map(
      ({ fullName }) => fullName,
    );
  };

  describe('department and program', () => {
    it('keeps the program within the department', async () => {
      const level = await harness.prisma.programLevel.create({
        data: { name: 'Bachelor' },
      });
      const department = (name: string, code: string) =>
        harness.prisma.department.create({ data: { name, code } });
      const computing = await department('Computing', 'DCI');
      const urdu = await department('Urdu', 'URDU');
      const bsUrdu = await harness.prisma.program.create({
        data: {
          name: 'BS Urdu',
          code: 'BSU',
          levelId: level.id,
          departmentId: urdu.id,
        },
      });

      const refused = await browser
        .post(PEOPLE)
        .send({
          typeId: students.id,
          fullName: 'Ada Lovelace',
          identifier: 'CS-01',
          departmentId: computing.id,
          programId: bsUrdu.id,
        })
        .expect(400);
      expect(refused.body.error.fields.programId[0]).toContain(
        'BS Urdu belongs to Urdu',
      );

      const alone = await browser
        .post(PEOPLE)
        .send({
          typeId: students.id,
          fullName: 'Ada Lovelace',
          identifier: 'CS-01',
          programId: bsUrdu.id,
        })
        .expect(400);
      expect(alone.body.error.fields).toEqual({
        programId: ['Choose a department first'],
      });

      const person = await add({ departmentId: urdu.id, programId: bsUrdu.id });
      expect(person.programId).toBe(bsUrdu.id);
    });
  });

  describe('records', () => {
    it('adds, edits and deletes a person, with a readable history', async () => {
      const person = await add({ nationalId: '3520212345671' });
      expect(person).toMatchObject({
        nationalId: '35202-1234567-1',
        state: 'active',
        email: null,
      });

      const path = `${PEOPLE}/${person.id}`;
      const updated = await browser
        .put(path)
        .send({
          fullName: 'Ada King',
          identifier: 'cs-01',
          nationalId: '3520212345671',
          dateOfBirth: '1815-12-10',
        })
        .expect(400);
      expect(updated.body.error.fields).toHaveProperty('dateOfBirth');

      await browser
        .put(path)
        .send({
          fullName: 'Ada King',
          identifier: 'cs-01',
          nationalId: '3520212345671',
          dateOfBirth: '2004-12-10',
        })
        .expect(200);
      const history = await browser.get(`${path}/history`).expect(200);
      expect(history.body).toMatchObject([
        {
          action: 'person.updated',
          actorName: 'Test User',
          changedFields: ['fullName', 'dateOfBirth'],
        },
        { action: 'person.created', changedFields: [] },
      ]);

      await browser.delete(path).expect(204);
      await browser.get(path).expect(404);
      const log = await harness.prisma.auditLog.findFirstOrThrow({
        where: { action: 'person.deleted' },
      });
      expect(log.before).toMatchObject({
        fullName: 'Ada King',
        nationalId: '***67-1',
      });
    });

    it('allows an identifier once per type, in any letter case', async () => {
      await add();
      const response = await browser
        .post(PEOPLE)
        .send({ typeId: students.id, fullName: 'Eve', identifier: 'cs-01' })
        .expect(409);
      expect(response.body.error.fields).toHaveProperty('identifier');
      await add({ typeId: staff.id });
    });

    it('searches and filters', async () => {
      const department = await harness.prisma.department.create({
        data: { name: 'Computing', code: 'DCI' },
      });
      await add({ departmentId: department.id, phone: '0300 1234567' });
      const alan = await add({ fullName: 'Alan Turing', identifier: 'CS-02' });
      await harness.prisma.person.update({
        where: { id: alan.id as string },
        data: { status: 'BLOCKED' },
      });
      expect(await names('q=love')).toEqual(['Ada Lovelace']);
      expect(await names('q=turing%20cs-02')).toEqual(['Alan Turing']);
      expect(await names('q=0300123')).toEqual(['Ada Lovelace']);
      expect(await names(`departmentId=${department.id}`)).toEqual([
        'Ada Lovelace',
      ]);
      expect(await names('state=blocked')).toEqual(['Alan Turing']);
      expect(await names('state=active')).toEqual(['Ada Lovelace']);
    });

    it('protects a department that people belong to', async () => {
      const department = await harness.prisma.department.create({
        data: { name: 'Computing', code: 'DCI' },
      });
      await add({ departmentId: department.id });
      const admin = await harness.signInWith(['lookup.manage']);
      await admin.browser
        .delete(`/api/v1/departments/${department.id}`)
        .expect(409);
    });
  });

  describe('access by person type', () => {
    it('keeps a role limited to one type away from the others', async () => {
      const student = await add();
      const employee = await add({ typeId: staff.id, fullName: 'Grace' });
      const hr = await harness.signInWith(
        ALL.map((permission) => `${permission}:${staff.id}`),
      );

      expect(await names('', hr.browser)).toEqual(['Grace']);
      expect(await names(`typeId=${students.id}`, hr.browser)).toEqual([]);
      await hr.browser.get(`${PEOPLE}/${employee.id}`).expect(200);

      const path = `${PEOPLE}/${student.id}`;
      const body = { fullName: 'X', identifier: 'X' };
      await hr.browser.get(path).expect(403);
      await hr.browser.get(`${path}/history`).expect(403);
      await hr.browser.get(`${path}/photo`).expect(403);
      await hr.browser.put(path).send(body).expect(403);
      await hr.browser.delete(path).expect(403);
      await hr.browser.delete(`${path}/photo`).expect(403);
      await hr.browser
        .post(PEOPLE)
        .send({ ...body, typeId: students.id })
        .expect(403);

      // A mixed selection changes nobody
      await hr.browser
        .post(`${PEOPLE}/blocked`)
        .send({ ids: [employee.id, student.id], blocked: true })
        .expect(403);
      expect(await names('state=blocked')).toEqual([]);
    });

    it('does not let a limited role hand out the permission for everyone', async () => {
      const limited = await harness.signInWith([
        'role.manage',
        `person.read:${staff.id}`,
      ]);
      const create = (permission: string): ReturnType<Browser['post']> =>
        limited.browser.post('/api/v1/roles').send({
          name: permission,
          description: '',
          permissions: [permission],
        });
      await create('person.read').expect(403);
      await create(`person.read:${students.id}`).expect(403);
      await create(`person.read:${staff.id}`).expect(201);
    });

    it('rejects limits that make no sense', async () => {
      const role = await harness.createRole('all');
      const admin = await harness.signIn(await harness.createUser({}, [role]));
      for (const permission of [
        `user.read:${staff.id}`,
        'person.read:nobody',
        'person.read:*',
      ]) {
        await admin
          .post('/api/v1/roles')
          .send({ name: 'X', description: '', permissions: [permission] })
          .expect(400);
      }
    });
  });

  describe('blocking', () => {
    it('blocks and unblocks several people, and counts real changes', async () => {
      const first = await add();
      const second = await add({ identifier: 'CS-02' });
      const set = (blocked: boolean): ReturnType<Browser['post']> =>
        browser.post(`${PEOPLE}/blocked`).send({
          ids: [first.id, second.id],
          blocked,
          reason: 'Fees unpaid',
        });
      expect((await set(true).expect(200)).body).toEqual({ changed: 2 });
      expect((await set(true).expect(200)).body).toEqual({ changed: 0 });
      const person = await browser.get(`${PEOPLE}/${first.id}`);
      expect(person.body).toMatchObject({
        state: 'blocked',
        blockReason: 'Fees unpaid',
      });

      await set(false).expect(200);
      const after = await browser.get(`${PEOPLE}/${first.id}`);
      expect(after.body).toMatchObject({ state: 'active', blockReason: null });
    });
  });

  describe('photos', () => {
    it('stores, replaces, serves and removes a photo', async () => {
      const { id } = await add();
      const path = `${PEOPLE}/${id}/photo`;
      const image = await sharp({
        create: { width: 1000, height: 2000, channels: 3, background: '#0a0' },
      })
        .jpeg()
        .toBuffer();
      const first = await browser.put(path).attach('file', image, 'a.jpg');
      const second = await browser.put(path).attach('file', image, 'a.jpg');
      expect(second.body.photoVersion).not.toBe(first.body.photoVersion);

      const photo = await browser.get(path).expect(200);
      expect(photo.headers['cache-control']).toContain('private');
      expect((await sharp(photo.body as Buffer).metadata()).height).toBe(800);

      // Unlike the old system, a link alone is not enough
      await harness.browser().get(path).expect(401);
      const stranger = await harness.signInWith([]);
      await stranger.browser.get(path).expect(403);

      await browser.delete(path).expect(200);
      await browser.get(path).expect(404);
    });
  });

  describe('person types', () => {
    const type = {
      name: 'Visitor',
      pluralName: 'Visitors',
      isActive: true,
      hasPortal: false,
      fields: [
        { field: 'identifier', use: 'hidden', label: 'Pass No' },
        { field: 'phone', use: 'required', label: 'Mobile' },
      ],
      customFields: [
        {
          key: 'host',
          label: 'Host',
          type: 'text',
          required: true,
          options: [],
        },
      ],
    };

    it('adds a new kind of person without any code', async () => {
      const admin = await harness.signInWith(['person_type.manage', ...ALL]);
      const created = await admin.browser.post(TYPES).send(type).expect(201);
      expect(created.body).toMatchObject({ key: 'visitors' });
      // The identifier cannot be hidden, whatever was asked
      expect(created.body.fields[0]).toMatchObject({ use: 'required' });

      const typeId = created.body.id as string;
      const visitor = { typeId, fullName: 'Joan', identifier: 'V1' };
      const refused = await admin.browser
        .post(PEOPLE)
        .send(visitor)
        .expect(400);
      expect(refused.body.error.fields).toEqual({
        phone: ['Mobile is required'],
        'customFields.host': ['Host is required'],
      });
      const person = await add(
        { ...visitor, phone: '0300-1234567', customFields: { host: 'Ada' } },
        admin.browser,
      );
      expect(person).toMatchObject({ customFields: { host: 'Ada' } });

      await admin.browser.delete(`${TYPES}/${typeId}`).expect(409);
    });

    it('keeps old values when a custom field is removed', async () => {
      const admin = await harness.signInWith(['person_type.manage', ...ALL]);
      const created = await admin.browser.post(TYPES).send(type);
      const typeId = created.body.id as string;
      const body = { fullName: 'Joan', identifier: 'V1', phone: '0300123' };
      const { id } = await add(
        { ...body, typeId, customFields: { host: 'Ada' } },
        admin.browser,
      );
      await admin.browser
        .put(`${TYPES}/${typeId}`)
        .send({ ...type, customFields: [] })
        .expect(200);
      const updated = await admin.browser.put(`${PEOPLE}/${id}`).send(body);
      expect(updated.body.customFields).toEqual({ host: 'Ada' });
    });

    it('takes a deleted type out of every role', async () => {
      const admin = await harness.signInWith(['person_type.manage']);
      const role = await harness.createRole([`person.read:${staff.id}`]);
      await admin.browser.delete(`${TYPES}/${staff.id}`).expect(204);
      const left = await harness.prisma.rolePermission.count({
        where: { roleId: role.id },
      });
      expect(left).toBe(0);
    });

    it('needs choices for a choice field', async () => {
      const admin = await harness.signInWith(['person_type.manage']);
      const response = await admin.browser
        .post(TYPES)
        .send({
          ...type,
          customFields: [{ ...type.customFields[0], type: 'choice' }],
        })
        .expect(400);
      expect(response.body.error.fields).toHaveProperty([
        'customFields.0.options',
      ]);
    });
  });

  describe('drafts', () => {
    it('keeps each one to its author and person type', async () => {
      const type = await harness.createPersonType();
      const ann = await harness.signInWith(['person.manage']);
      const bob = await harness.signInWith(['person.manage']);
      const DRAFTS = '/api/v1/person-drafts';
      const id = randomUUID();
      const draft = { typeId: type.id, values: { fullName: 'Ada' } };
      await ann.browser.put(`${DRAFTS}/${id}`).send(draft).expect(200);
      await ann.browser
        .put(`${DRAFTS}/${id}`)
        .send({ ...draft, values: { fullName: 'Ada L' } })
        .expect(200);
      const mine = await ann.browser.get(`${DRAFTS}?typeId=${type.id}`);
      expect(mine.body).toMatchObject([{ id, values: { fullName: 'Ada L' } }]);

      expect(
        (await bob.browser.get(`${DRAFTS}?typeId=${type.id}`)).body,
      ).toEqual([]);
      await bob.browser.put(`${DRAFTS}/${id}`).send(draft).expect(404);
      await bob.browser.delete(`${DRAFTS}/${id}`).expect(204);
      expect(
        (await ann.browser.get(`${DRAFTS}?typeId=${type.id}`)).body,
      ).toHaveLength(1);

      const reader = await harness.signInWith(['person.read']);
      await reader.browser.get(`${DRAFTS}?typeId=${type.id}`).expect(403);
    });
  });
});
