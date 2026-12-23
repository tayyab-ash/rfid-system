import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type {
  Card,
  CardStatus,
  Person,
  PersonType,
} from '../generated/prisma/client';
import { ScanCleanupService } from '../src/modules/scans/scan-cleanup.service';
import { Browser, Harness } from './harness';

const SCANS = '/api/v1/scans';
const DEVICES = '/api/v1/devices';
const DEVICE_SCANS = '/api/v1/device/scans';
const PRESENCE = '/api/v1/presence';
const NOTIFICATIONS = '/api/v1/notifications';

describe('gate', () => {
  let harness: Harness;
  let students: PersonType;

  beforeAll(async () => {
    harness = await Harness.start();
  });
  beforeEach(async () => {
    await harness.reset();
    students = await harness.createPersonType();
  });
  afterAll(() => harness.app.close());

  const createCard = async (
    rfidNumber: string,
    person: Partial<Person> = {},
    status: CardStatus = 'DELIVERED',
    type = students,
  ): Promise<Card> => {
    const cardType = await harness.prisma.cardType.create({
      data: { name: randomUUID(), personTypeId: type.id },
    });
    const { id } = await harness.prisma.person.create({
      data: {
        fullName: 'Ada Lovelace',
        identifier: randomUUID().slice(0, 8).toUpperCase(),
        ...person,
        typeId: type.id,
        customFields: {},
      },
    });
    return harness.prisma.card.create({
      data: {
        cardNumber: randomUUID(),
        cardTypeId: cardType.id,
        personId: id,
        rfidNumber,
        status,
      },
    });
  };
  const scan = (browser: Browser, rfidNumber: string): request.Test =>
    browser.post(SCANS).send({ rfidNumber }).expect(200);
  const addDevice = async (
    browser: Browser,
    name = 'Main gate',
    mode = 'CHECK',
  ): Promise<{ id: string; key: string }> => {
    const { body } = await browser
      .post(DEVICES)
      .send({ name, isActive: true, mode })
      .expect(201);
    return { id: body.device.id as string, key: body.key as string };
  };
  /** A reader has no cookies and sends no Origin. */
  const deviceScan = (key: string, rfidNumber: string): request.Test =>
    request(harness.app.getHttpServer())
      .post(DEVICE_SCANS)
      .set('X-Device-Key', key)
      .send({ rfidNumber });

  describe('the gate screen', () => {
    it('answers in any notation and logs who checked', async () => {
      await createCard('04A21B9F', { identifier: 'CS-01' });
      const { browser } = await harness.signInWith([
        'gate.validate',
        'scan.read',
      ]);
      const { body } = await scan(browser, '04:a2:1b:9f');
      expect(body).toMatchObject({
        result: 'VALID',
        rfidNumber: '04A21B9F',
        person: { fullName: 'Ada Lovelace', identifier: 'CS-01', photo: null },
      });
      expect(body.card).toBeUndefined();
      expect((await scan(browser, 'FFFF')).body).toMatchObject({
        result: 'UNKNOWN',
        person: null,
      });

      const log = await browser.get(SCANS).expect(200);
      expect(log.body.total).toBe(2);
      expect(log.body.items[1]).toMatchObject({
        result: 'VALID',
        userName: 'Test User',
        deviceName: null,
      });
    });

    it('follows the gate rules at once', async () => {
      await createCard('AAAA', {}, 'ASSIGNED');
      const { browser } = await harness.signInWith([
        'gate.validate',
        'gate.manage',
      ]);
      expect((await scan(browser, 'AAAA')).body.result).toBe('NOT_DELIVERED');
      await browser
        .put('/api/v1/settings/gate')
        .send({ allowExpired: false, allowUndelivered: true })
        .expect(200);
      expect((await scan(browser, 'AAAA')).body.result).toBe('VALID');
    });

    it('needs its own permission, and refuses nonsense', async () => {
      const guard = await harness.signInWith(['gate.validate']);
      await guard.browser.get(SCANS).expect(403);
      await guard.browser.get(DEVICES).expect(403);
      for (const rfidNumber of ['', '--', '<b>', 'a'.repeat(101)]) {
        await guard.browser.post(SCANS).send({ rfidNumber }).expect(400);
      }
      const other = await harness.signInWith(['scan.read', 'card.read']);
      await other.browser.post(SCANS).send({ rfidNumber: 'AAAA' }).expect(403);
    });
  });

  describe('devices', () => {
    it('opens the gate with its key and nothing else', async () => {
      await createCard('AAAA', { identifier: 'CS-01' });
      const { browser } = await harness.signInWith([
        'gate.manage',
        'scan.read',
      ]);
      const { key } = await addDevice(browser);

      const allowed = await deviceScan(key, 'aa:aa').expect(200);
      expect(allowed.body).toMatchObject({
        allowed: true,
        result: 'VALID',
        person: { fullName: 'Ada Lovelace', identifier: 'CS-01' },
      });
      const refused = await deviceScan(key, 'BBBB').expect(200);
      expect(refused.body).toMatchObject({
        allowed: false,
        message: 'Unknown card',
      });
      await deviceScan('wrong', 'AAAA').expect(401);
      await request(harness.app.getHttpServer())
        .get(SCANS)
        .set('X-Device-Key', key)
        .expect(401);

      const { body } = await browser.get(DEVICES).expect(200);
      expect(body[0]).toMatchObject({
        name: 'Main gate',
        keyHint: key.slice(-4),
      });
      expect(body[0].lastSeenAt).not.toBeNull();
      expect(JSON.stringify(body)).not.toContain(key);
      const log = await browser.get(SCANS).expect(200);
      expect(log.body.items[0].deviceName).toBe('Main gate');
    });

    it('stops a replaced key and a switched off device', async () => {
      const { browser } = await harness.signInWith(['gate.manage']);
      const { id, key } = await addDevice(browser);
      const replaced = await browser.post(`${DEVICES}/${id}/key`).expect(200);
      const newKey = replaced.body.key as string;
      await deviceScan(key, 'AAAA').expect(401);
      await deviceScan(newKey, 'AAAA').expect(200);
      await browser
        .put(`${DEVICES}/${id}`)
        .send({ name: 'Main gate', isActive: false, mode: 'CHECK' })
        .expect(200);
      await deviceScan(newKey, 'AAAA').expect(401);
    });

    it('keeps names unique, and devices that are in the log', async () => {
      const { browser } = await harness.signInWith(['gate.manage']);
      const { id, key } = await addDevice(browser);
      await browser
        .post(DEVICES)
        .send({ name: 'main GATE', isActive: true, mode: 'CHECK' })
        .expect(400);
      const unused = await addDevice(browser, 'Back gate');
      await browser.delete(`${DEVICES}/${unused.id}`).expect(204);
      await deviceScan(key, 'AAAA').expect(200);
      await browser.delete(`${DEVICES}/${id}`).expect(409);
    });
  });

  describe('entry and exit', () => {
    const insideNow = async (browser: Browser): Promise<string[]> => {
      const { body } = await browser
        .get(`${PRESENCE}?sort=fullName&order=asc`)
        .expect(200);
      return (body.items as { person: { fullName: string } }[]).map(
        ({ person }) => person.fullName,
      );
    };
    /** Makes the scans so far old enough to not count as a second tap. */
    const later = async (minutes = 5): Promise<void> => {
      await harness.prisma.$executeRaw`
        UPDATE scans
        SET created_at = created_at - make_interval(mins => ${minutes}::int)`;
      await harness.prisma.$executeRaw`
        UPDATE presences
        SET entered_at = entered_at - make_interval(mins => ${minutes}::int)`;
    };
    const signIn = async (): Promise<Browser> =>
      (await harness.signInWith(['gate.manage', 'gate.validate', 'scan.read']))
        .browser;

    it('takes turns at a gate for both, and counts a second tap once', async () => {
      const card = await createCard('AAAA', { fullName: 'Ada' });
      const browser = await signIn();
      const { key } = await addDevice(browser, 'Main gate', 'BOTH');

      for (let tap = 0; tap < 2; tap++) {
        const { body } = await deviceScan(key, 'AAAA').expect(200);
        expect(body).toMatchObject({
          allowed: true,
          direction: 'ENTRY',
          message: 'Welcome',
        });
      }
      expect(await harness.prisma.scan.count()).toBe(1);
      expect(await insideNow(browser)).toEqual(['Ada']);

      await later();
      expect((await deviceScan(key, 'AAAA')).body).toMatchObject({
        direction: 'EXIT',
        message: 'Goodbye',
      });
      expect(await insideNow(browser)).toEqual([]);
      const { body } = await browser
        .get(`${PRESENCE}/people/${card.personId}`)
        .expect(200);
      expect(body.enteredAt).toBeNull();
      expect(body.lastLeftAt).not.toBeNull();
      const log = await browser.get(`${SCANS}?direction=EXIT`).expect(200);
      expect(log.body.total).toBe(1);
    });

    it('counts two scans at the same moment as one entry', async () => {
      await createCard('AAAA', { fullName: 'Ada' });
      const browser = await signIn();
      const { key } = await addDevice(browser, 'Main gate', 'BOTH');
      const answers = await Promise.all(
        [1, 2, 3].map(() => deviceScan(key, 'AAAA')),
      );
      expect(answers.map(({ body }) => body.direction as string)).toEqual([
        'ENTRY',
        'ENTRY',
        'ENTRY',
      ]);
      expect(await harness.prisma.scan.count()).toBe(1);
      expect(await insideNow(browser)).toEqual(['Ada']);
    });

    it('lets a blocked person leave but not enter, and tells security', async () => {
      const { personId } = await createCard('AAAA', { fullName: 'Ada' });
      const browser = await signIn();
      const security = await harness.signInWith(['person.block']);
      const at = (mode: string): request.Test =>
        browser.post(SCANS).send({ rfidNumber: 'AAAA', mode }).expect(200);
      expect((await at('ENTRY')).body.result).toBe('VALID');
      await harness.prisma.person.update({
        where: { id: personId },
        data: { status: 'BLOCKED' },
      });
      expect((await at('EXIT')).body).toMatchObject({
        result: 'VALID',
        direction: 'EXIT',
      });
      expect(await insideNow(browser)).toEqual([]);
      const { body } = await security.browser.get(NOTIFICATIONS).expect(200);
      expect(body.items).toMatchObject([
        { kind: 'BLOCKED_LEFT', subject: 'Ada' },
      ]);
      expect((await at('ENTRY')).body.result).toBe('BLOCKED');
      expect(await insideNow(browser)).toEqual([]);
    });

    it('changes nothing for a refused card or a gate that only checks', async () => {
      const card = await createCard('AAAA', { fullName: 'Ada' });
      const browser = await signIn();
      expect((await scan(browser, 'AAAA')).body.direction).toBeNull();
      expect(await insideNow(browser)).toEqual([]);

      const at = (mode: string): request.Test =>
        browser.post(SCANS).send({ rfidNumber: 'AAAA', mode });
      await at('ENTRY').expect(200);
      await harness.prisma.card.update({
        where: { id: card.id },
        data: { status: 'LOST' },
      });
      expect((await at('EXIT').expect(200)).body.result).toBe('LOST');
      expect(await insideNow(browser)).toEqual(['Ada']);
      await at('SIDEWAYS').expect(400);
    });

    it('drops people who never scanned out, unless told not to', async () => {
      await createCard('AAAA', { fullName: 'Ada' });
      const browser = await signIn();
      await browser
        .post(SCANS)
        .send({ rfidNumber: 'AAAA', mode: 'ENTRY' })
        .expect(200);
      await later(13 * 60);
      expect(await insideNow(browser)).toEqual(['Ada']);

      const rules = { allowExpired: false, allowUndelivered: false };
      const save = (leaveAfterHours: number | null): request.Test =>
        browser
          .put('/api/v1/settings/gate')
          .send({ ...rules, leaveAfterHours });
      await save(12).expect(200);
      expect(await insideNow(browser)).toEqual([]);
      await save(null).expect(200);
      expect(await insideNow(browser)).toEqual(['Ada']);
      await save(5).expect(400);
    });

    it('shows a limited role only its person type, and says so', async () => {
      const staff = await harness.createPersonType();
      const ada = await createCard('AAAA', { fullName: 'Ada' });
      await createCard('BBBB', { fullName: 'Grace' }, 'DELIVERED', staff);
      const browser = await signIn();
      for (const rfidNumber of ['AAAA', 'BBBB']) {
        await browser.post(SCANS).send({ rfidNumber, mode: 'ENTRY' });
      }
      const all = await browser.get(`${PRESENCE}/roll-call`).expect(200);
      expect(all.body.people).toHaveLength(2);
      expect(all.body.isComplete).toBe(true);

      const hr = await harness.signInWith([`scan.read:${staff.id}`]);
      expect(await insideNow(hr.browser)).toEqual(['Grace']);
      const some = await hr.browser.get(`${PRESENCE}/roll-call`).expect(200);
      expect(some.body.people).toHaveLength(1);
      expect(some.body.isComplete).toBe(false);
      await hr.browser.get(`${PRESENCE}/people/${ada.personId}`).expect(403);
      const guard = await harness.signInWith(['gate.validate']);
      await guard.browser.get(PRESENCE).expect(403);
    });
  });

  describe('the log', () => {
    it('shows a limited role only its person type', async () => {
      const staff = await harness.createPersonType();
      await createCard('AAAA', { fullName: 'Ada' });
      await createCard('BBBB', { fullName: 'Grace' }, 'DELIVERED', staff);
      const guard = await harness.signInWith(['gate.validate']);
      for (const number of ['AAAA', 'BBBB', 'CCCC']) {
        await scan(guard.browser, number);
      }
      const hr = await harness.signInWith([`scan.read:${staff.id}`]);
      const { body } = await hr.browser.get(SCANS).expect(200);
      expect(body.total).toBe(1);
      expect(body.items[0].person.fullName).toBe('Grace');
    });

    it('filters by result, text and date', async () => {
      await createCard('AAAA', { fullName: 'Ada' });
      const { browser } = await harness.signInWith([
        'gate.validate',
        'scan.read',
      ]);
      await scan(browser, 'AAAA');
      await scan(browser, 'FFFF');
      // Just before and after midnight in Karachi
      const noCard = { rfidNumber: 'OLD', result: 'UNKNOWN' } as const;
      await harness.prisma.scan.createMany({
        data: [
          { ...noCard, createdAt: new Date('2026-01-31T18:59:59Z') },
          { ...noCard, createdAt: new Date('2026-01-31T19:00:00Z') },
        ],
      });
      const totalOf = async (query: string): Promise<number> =>
        (await browser.get(`${SCANS}?${query}`).expect(200)).body
          .total as number;

      expect(await totalOf('result=VALID')).toBe(1);
      expect(await totalOf('result=REFUSED')).toBe(3);
      expect(await totalOf('q=ada')).toBe(1);
      expect(await totalOf('q=ff:ff')).toBe(1);
      expect(await totalOf('to=2026-01-31')).toBe(1);
      expect(await totalOf('from=2026-02-01&to=2026-02-01')).toBe(1);
      await browser.get(`${SCANS}?from=2026-02-30`).expect(400);
    });
  });

  it('deletes old scans only when there is a limit', async () => {
    const cleanup = harness.app.get(ScanCleanupService, { strict: false });
    const scan = { rfidNumber: 'OLD', result: 'UNKNOWN' } as const;
    await harness.prisma.scan.createMany({
      data: [{ ...scan, createdAt: new Date('2020-01-01') }, scan],
    });
    expect(await cleanup.removeOld()).toBe(0);
    const { browser } = await harness.signInWith(['gate.manage']);
    const rules = { allowExpired: false, allowUndelivered: false };
    const save = (keepScansMonths: number | null): request.Test =>
      browser.put('/api/v1/settings/gate').send({ ...rules, keepScansMonths });
    await save(1).expect(400);
    await save(6).expect(200);
    expect(await cleanup.removeOld()).toBe(1);
    expect(await harness.prisma.scan.count()).toBe(1);
  });

  describe('notifications', () => {
    it('warns about a lost card once, and counts repeated tries', async () => {
      const card = await createCard('AAAA', { fullName: 'Ada' }, 'LOST');
      const security = await harness.signInWith([
        `person.block:${students.id}`,
      ]);
      const stranger = await harness.signInWith([
        `person.block:${randomUUID()}`,
      ]);
      const guard = await harness.signInWith(['gate.validate']);
      await scan(guard.browser, 'AAAA');
      await scan(guard.browser, 'AAAA');

      const { body } = await security.browser.get(NOTIFICATIONS).expect(200);
      expect(body.unread).toBe(1);
      expect(body.items).toMatchObject([
        {
          kind: 'CARD_REFUSED',
          count: 2,
          subject: 'Ada',
          detail: 'Card reported lost',
          entityId: card.personId,
          isRead: false,
        },
      ]);
      for (const { browser } of [stranger, guard]) {
        expect((await browser.get(NOTIFICATIONS)).body.items).toEqual([]);
      }

      // After reading it, the next try is news again
      await security.browser.post(`${NOTIFICATIONS}/read`).send({}).expect(204);
      await scan(guard.browser, 'AAAA');
      const after = await security.browser.get(NOTIFICATIONS);
      expect(after.body.unread).toBe(1);
      expect(after.body.items).toHaveLength(2);
      expect(after.body.items[0].count).toBe(1);
    });

    it('marks only your own as read', async () => {
      await createCard('AAAA', {}, 'LOST');
      const ann = await harness.signInWith(['person.block']);
      const bob = await harness.signInWith(['person.block']);
      const guard = await harness.signInWith(['gate.validate']);
      await scan(guard.browser, 'AAAA');
      const { body } = await ann.browser.get(NOTIFICATIONS);
      await bob.browser
        .post(`${NOTIFICATIONS}/read`)
        .send({ ids: [body.items[0].id] })
        .expect(204);
      expect((await ann.browser.get(NOTIFICATIONS)).body.unread).toBe(1);
    });
  });
});
