import { randomUUID } from 'node:crypto';
import type {
  Card,
  CardStatus,
  CardType,
  Person,
  PersonType,
  Prisma,
  Program,
} from '../generated/prisma/client';
import { today } from '../src/common/dates';
import { Browser, Harness } from './harness';

describe('reports', () => {
  let harness: Harness;
  let students: PersonType;
  let idCard: CardType;

  beforeAll(async () => {
    harness = await Harness.start();
  });
  beforeEach(async () => {
    await harness.reset();
    students = await harness.createPersonType();
    idCard = await createCardType('Student ID', students);
  });
  afterAll(() => harness.app.close());

  const createCardType = (name: string, type: PersonType): Promise<CardType> =>
    harness.prisma.cardType.create({ data: { name, personTypeId: type.id } });
  const createProgram = async (name: string): Promise<Program> =>
    harness.prisma.program.create({
      data: {
        name,
        code: name,
        level: { create: { name: `Level of ${name}` } },
      },
    });
  const createPerson = (
    data: Partial<Person> = {},
    type = students,
  ): Promise<Person> =>
    harness.prisma.person.create({
      data: {
        fullName: 'Ada Lovelace',
        identifier: randomUUID().slice(0, 8).toUpperCase(),
        ...data,
        typeId: type.id,
        customFields: {},
      },
    });
  const createCard = (
    person: Person,
    status: CardStatus,
    cardType = idCard,
  ): Promise<Card> =>
    harness.prisma.card.create({
      data: {
        cardNumber: randomUUID(),
        personId: person.id,
        cardTypeId: cardType.id,
        status,
        rfidNumber: ['ASSIGNED', 'DELIVERED'].includes(status)
          ? randomUUID().toUpperCase()
          : null,
      },
    });
  const download = async (
    browser: Browser,
    path: string,
  ): Promise<string[]> => {
    const { body, headers } = await browser
      .get(`/api/v1/${path}`)
      .responseType('blob')
      .expect(200);
    expect(headers['content-disposition']).toContain(`-${today()}.csv"`);
    return (body as Buffer).toString('utf8').trim().split('\r\n');
  };

  describe('cards by program', () => {
    it('counts people once, and agrees with the people list', async () => {
      const cs = await createProgram('BSCS');
      const library = await createCardType('Library', students);
      const ada = await createPerson({ programId: cs.id });
      await createCard(ada, 'LOST');
      await createCard(ada, 'DELIVERED');
      await createCard(ada, 'DELIVERED', library);
      await createPerson({ programId: cs.id });
      await createPerson();
      const { browser } = await harness.signInWith([
        'report.read',
        'person.read',
        'card.read',
      ]);
      const report = `/api/v1/reports/cards?typeId=${students.id}`;
      const none = { pending: 0, printed: 0, assigned: 0 };
      expect((await browser.get(report).expect(200)).body).toEqual([
        {
          id: cs.id,
          name: 'BSCS',
          people: 2,
          neverRequested: 1,
          delivered: 1,
          lost: 1,
          ...none,
        },
        {
          id: null,
          name: null,
          people: 1,
          neverRequested: 1,
          delivered: 0,
          lost: 0,
          ...none,
        },
      ]);
      const byLibrary = await browser.get(`${report}&cardTypeId=${library.id}`);
      expect(byLibrary.body[0]).toMatchObject({ lost: 0, delivered: 1 });

      const totalOf = async (query: string): Promise<number> =>
        (
          await browser
            .get(`/api/v1/people?typeId=${students.id}&${query}`)
            .expect(200)
        ).body.total as number;
      expect(await totalOf(`programId=${cs.id}&card=none`)).toBe(1);
      expect(await totalOf('card=LOST')).toBe(1);
      expect(await totalOf(`card=LOST&cardTypeId=${library.id}`)).toBe(0);
    });

    it('is limited to the person types of the role', async () => {
      const staff = await harness.createPersonType();
      const { browser } = await harness.signInWith([`report.read:${staff.id}`]);
      const path = '/api/v1/reports/cards?typeId=';
      await browser.get(`${path}${staff.id}`).expect(200);
      await browser.get(`${path}${students.id}`).expect(403);
      await browser.get('/api/v1/reports/payments').expect(403);
    });
  });

  it('counts the gate for every day, also the quiet ones', async () => {
    const ada = await createPerson();
    const at = (time: string): { createdAt: Date; rfidNumber: string } => ({
      createdAt: new Date(time),
      rfidNumber: 'AAAA',
    });
    await harness.prisma.scan.createMany({
      data: [
        // 23:59 on the first and 00:00 on the second day in Karachi
        { ...at('2026-01-01T18:59:00Z'), result: 'VALID', personId: ada.id },
        { ...at('2026-01-01T19:00:00Z'), result: 'LOST', personId: ada.id },
        { ...at('2026-01-01T19:00:00Z'), result: 'UNKNOWN' },
      ],
    });
    const all = await harness.signInWith(['report.read']);
    const path = '/api/v1/reports/gate?from=2026-01-01&to=2026-01-03';
    expect((await all.browser.get(path).expect(200)).body).toEqual({
      days: [
        { date: '2026-01-01', allowed: 1, refused: 0 },
        { date: '2026-01-02', allowed: 0, refused: 2 },
        { date: '2026-01-03', allowed: 0, refused: 0 },
      ],
      reasons: [
        { result: 'LOST', count: 1 },
        { result: 'UNKNOWN', count: 1 },
      ],
    });
    // Unknown cards belong to nobody's person type
    const limited = await harness.signInWith([`report.read:${students.id}`]);
    const { body } = await limited.browser.get(path).expect(200);
    expect(body.reasons).toEqual([{ result: 'LOST', count: 1 }]);
    await all.browser
      .get('/api/v1/reports/gate?from=2025-01-01&to=2026-01-03')
      .expect(400);
  });

  it('measures time inside, and guesses nothing without an exit', async () => {
    const ada = await createPerson({ fullName: 'Ada' });
    const grace = await createPerson({ fullName: 'Grace' });
    const move = (
      personId: string,
      direction: 'ENTRY' | 'EXIT',
      time: string,
    ): Prisma.ScanCreateManyInput => ({
      personId,
      direction,
      createdAt: new Date(time),
      rfidNumber: 'AAAA',
      result: 'VALID',
    });
    await harness.prisma.scan.createMany({
      data: [
        move(ada.id, 'ENTRY', '2026-01-01T04:00:00Z'),
        move(ada.id, 'EXIT', '2026-01-01T05:30:00Z'),
        // Goes on after midnight in Karachi, and counts on the day it began
        move(ada.id, 'ENTRY', '2026-01-01T18:00:00Z'),
        move(ada.id, 'EXIT', '2026-01-01T20:00:00Z'),
        move(grace.id, 'ENTRY', '2026-01-01T04:00:00Z'),
        move(grace.id, 'ENTRY', '2026-01-01T09:00:00Z'),
        move(grace.id, 'EXIT', '2026-01-01T10:00:00Z'),
      ],
    });
    const { browser } = await harness.signInWith(['report.read']);
    const period = 'from=2026-01-01&to=2026-01-01';
    const movement = await browser
      .get(`/api/v1/reports/movement?${period}`)
      .expect(200);
    expect(movement.body.days).toEqual([
      { date: '2026-01-01', entries: 4, exits: 2 },
    ]);
    expect(movement.body.hours).toHaveLength(24);
    expect(movement.body.hours[9]).toEqual({ hour: 9, entries: 2, exits: 0 });

    const path = `/api/v1/reports/time-inside?${period}`;
    const { body } = await browser.get(path).expect(200);
    expect(body.total).toBe(2);
    expect(body.items).toMatchObject([
      { fullName: 'Ada', visits: 2, minutes: 210, missedExits: 0 },
      { fullName: 'Grace', visits: 2, minutes: 60, missedExits: 1 },
    ]);
    expect((await browser.get(`${path}&q=grace`)).body.total).toBe(1);
    const other = await harness.signInWith([`report.read:${randomUUID()}`]);
    expect((await other.browser.get(path)).body.total).toBe(0);
    await browser
      .get(`/api/v1/reports/time-inside/export/csv?${period}`)
      .expect(403);
  });

  it('adds up payments by month', async () => {
    const card = await createCard(await createPerson(), 'PENDING');
    await harness.prisma.voucher.create({
      data: {
        cardId: card.id,
        amount: '500.50',
        currency: 'Rs.',
        status: 'PAID',
        paidAt: new Date(),
      },
    });
    const { browser } = await harness.signInWith(['payment.manage']);
    const { body } = await browser.get('/api/v1/reports/payments').expect(200);
    expect(body).toEqual([
      {
        month: today().slice(0, 7),
        currency: 'Rs.',
        count: 1,
        amount: 500.5,
      },
    ]);
    const listed = async (day: string): Promise<number> =>
      (
        await browser
          .get(`/api/v1/vouchers?paidFrom=${day}&paidTo=${day}`)
          .expect(200)
      ).body.total as number;
    expect(await listed(today())).toBe(1);
    expect(await listed('2020-01-01')).toBe(0);
  });

  it('shows on the dashboard only what someone may open', async () => {
    const staff = await harness.createPersonType();
    await createCard(await createPerson(), 'DELIVERED');
    const expired = await createCard(
      await createPerson({}, staff),
      'DELIVERED',
      await createCardType('Staff ID', staff),
    );
    await harness.prisma.card.update({
      where: { id: expired.id },
      data: { validTill: new Date('2020-01-01') },
    });
    const guard = await harness.signInWith(['gate.validate']);
    expect((await guard.browser.get('/api/v1/dashboard')).body).toEqual({
      people: null,
      cards: null,
      payments: null,
      gate: null,
      inside: null,
    });

    const hr = await harness.signInWith([
      `person.read:${staff.id}`,
      `card.read:${staff.id}`,
    ]);
    const { body } = await hr.browser.get('/api/v1/dashboard').expect(200);
    expect(body.people).toMatchObject([
      { key: staff.key, total: 1, expired: 1, blocked: 0 },
    ]);
    // Only the staff card, which expired
    expect(body.cards.byStatus).toEqual([{ status: 'DELIVERED', count: 1 }]);
    expect(body.cards.requested).toHaveLength(30);
    expect(body.payments).toBeNull();

    const all = await harness.signInWith(['card.read']);
    const cards = (await all.browser.get('/api/v1/dashboard')).body.cards;
    expect(cards.byStatus).toEqual([{ status: 'DELIVERED', count: 2 }]);
    expect(cards.requested.at(-1)).toEqual({ date: today(), count: 2 });
  });

  describe('exports', () => {
    it('saves what the list shows, in the columns of the person type', async () => {
      await createPerson({
        fullName: 'Ada',
        identifier: 'CS-01',
        email: '=cmd()',
      });
      await createPerson({ fullName: 'Bob', identifier: 'CS-02' });
      const { browser, user } = await harness.signInWith([
        'person.read',
        'data.export',
      ]);
      const [header, ...rows] = await download(
        browser,
        `people/export/csv?typeId=${students.id}&q=cs-01`,
      );
      expect(header).toMatch(/^.?Name,Status,ID number,National ID/);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatch(/^Ada,active,CS-01,/);
      expect(rows[0]).toContain("'=cmd()");

      const entry = await harness.prisma.auditLog.findFirstOrThrow({
        where: { action: 'data.exported' },
      });
      expect(entry).toMatchObject({
        actorId: user.id,
        after: { format: 'csv', rows: 1, filters: { q: 'cs-01' } },
      });
      await browser
        .get(`/api/v1/people/export/xlsx?typeId=${students.id}`)
        .expect(200);
      await browser
        .get(`/api/v1/people/export/pdf?typeId=${students.id}`)
        .expect(400);
    });

    it('needs both permissions for a person type', async () => {
      const staff = await harness.createPersonType();
      const staffCard = await createCardType('Staff ID', staff);
      await createCard(await createPerson({ fullName: 'Ada' }), 'PENDING');
      await createCard(
        await createPerson({ fullName: 'Grace' }, staff),
        'PENDING',
        staffCard,
      );
      const { browser } = await harness.signInWith([
        'card.read',
        `data.export:${staff.id}`,
      ]);
      const [, ...rows] = await download(browser, 'cards/export/csv');
      expect(rows).toHaveLength(1);
      expect(rows[0]).toContain('Grace');

      const reader = await harness.signInWith(['card.read']);
      await reader.browser.get('/api/v1/cards/export/csv').expect(403);
      // Being allowed to export does not mean being allowed to see
      const exporter = await harness.signInWith(['data.export']);
      expect(
        await download(exporter.browser, 'vouchers/export/csv'),
      ).toHaveLength(1);
    });
  });

  it('shows the audit log only to those who may see it', async () => {
    const admin = await harness.signInWith(['lookup.manage', 'audit.read']);
    await admin.browser
      .post('/api/v1/departments')
      .send({ name: 'Physics', code: 'PHY', isActive: true })
      .expect(201);
    const { body } = await admin.browser
      .get('/api/v1/audit-log?entityType=department&q=test')
      .expect(200);
    expect(body.items).toMatchObject([
      {
        action: 'department.created',
        actorName: 'Test User',
        before: null,
        after: { name: 'Physics' },
      },
    ]);
    await admin.browser.get('/api/v1/audit-log/export/csv').expect(403);
    const other = await harness.signInWith(['report.read']);
    await other.browser.get('/api/v1/audit-log').expect(403);
  });

  it('keeps saved views to their owner', async () => {
    const ann = await harness.signInWith([]);
    const bob = await harness.signInWith([]);
    const VIEWS = '/api/v1/views';
    const view = { table: 'cards', name: 'Lost', query: 'status=LOST' };
    await ann.browser.post(VIEWS).send(view).expect(201);
    // The same name replaces it
    const { body } = await ann.browser
      .post(VIEWS)
      .send({ ...view, query: 'status=LOST&q=a' })
      .expect(201);
    expect((await ann.browser.get(VIEWS)).body).toEqual([body]);
    expect((await bob.browser.get(VIEWS)).body).toEqual([]);
    await bob.browser.delete(`${VIEWS}/${body.id}`).expect(404);
    await ann.browser.delete(`${VIEWS}/${body.id}`).expect(204);
    await ann.browser
      .post(VIEWS)
      .send({ ...view, table: '../x' })
      .expect(400);
  });
});
