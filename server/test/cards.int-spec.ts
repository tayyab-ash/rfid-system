import { randomUUID } from 'node:crypto';
import type { CardType, Person, PersonType } from '../generated/prisma/client';
import { isGotenbergUp } from './gotenberg';
import { Browser, Harness } from './harness';

const CARDS = '/api/v1/cards';
const VOUCHERS = '/api/v1/vouchers';
const EVERYTHING = [
  'card.read',
  'card.request',
  'card.print',
  'card.assign',
  'card.deliver',
  'card.override',
  'payment.manage',
];

describe('cards', () => {
  let harness: Harness;
  let browser: Browser;
  let students: PersonType;
  let idCard: CardType;
  let ada: Person;

  beforeAll(async () => {
    harness = await Harness.start();
  });
  beforeEach(async () => {
    await harness.reset();
    students = await harness.createPersonType();
    idCard = await createCardType('Student ID');
    ada = await createPerson('Ada Lovelace', 'CS-01');
    ({ browser } = await harness.signInWith(EVERYTHING));
  });
  afterAll(() => harness.app.close());

  const createCardType = async (
    name: string,
    to = harness,
  ): Promise<CardType> => {
    const design = await to.prisma.design.create({
      data: {
        name,
        kind: 'CARD',
        html: '<section class="rfid-page">{{fullName}} {{card.number}}</section>',
        css: '',
        widthMm: 54,
        heightMm: 85.6,
        canvasWidth: 540,
        version: randomUUID(),
      },
    });
    return to.prisma.cardType.create({
      data: {
        name,
        personTypeId: students.id,
        designId: design.id,
        reprintFee: 500,
      },
    });
  };
  const createPerson = (
    fullName: string,
    identifier: string,
    data: Partial<Person> = {},
  ): Promise<Person> =>
    harness.prisma.person.create({
      data: {
        typeId: students.id,
        fullName,
        identifier,
        ...data,
        customFields: {},
      },
    });
  const request = (data: object = {}): ReturnType<Browser['post']> =>
    browser.post(CARDS).send({
      personId: ada.id,
      cardTypeId: idCard.id,
      priority: 'NORMAL',
      ...data,
    });
  const act = (
    id: string,
    action: string,
    body: object = {},
    by = browser,
  ): ReturnType<Browser['post']> =>
    by.post(`${CARDS}/${id}/${action}`).send(body);
  const print = (...ids: string[]): ReturnType<Browser['post']> =>
    browser.post(`${CARDS}/printed`).send({ ids });

  /** Takes a new card up to the given status. */
  const cardAt = async (
    status: 'PENDING' | 'PRINTED' | 'ASSIGNED' | 'DELIVERED',
    data: object = {},
    rfidNumber = '04A21B',
  ): Promise<string> => {
    const { body } = await request(data).expect(201);
    const id = body.id as string;
    if (status === 'PENDING') return id;
    await print(id).expect(200, { changed: 1 });
    if (status === 'PRINTED') return id;
    await act(id, 'rfid', { rfidNumber }).expect(200);
    if (status === 'ASSIGNED') return id;
    const person = await harness.prisma.person.findFirstOrThrow({
      where: { cards: { some: { id } } },
    });
    await act(id, 'deliver', {
      proof: 'identifier',
      value: person.identifier,
    }).expect(200);
    return id;
  };

  describe('the whole journey', () => {
    it('goes from request to delivery, then to a paid reprint', async () => {
      const id = await cardAt('DELIVERED');
      const delivered = await browser.get(`${CARDS}/${id}`).expect(200);
      expect(delivered.body).toMatchObject({
        status: 'DELIVERED',
        rfidNumber: '04A21B',
        voucher: null,
        person: { fullName: 'Ada Lovelace' },
        requestedByName: 'Test User',
      });
      expect(delivered.body.cardNumber).toMatch(/^\d{12}$/);

      // A second first card is refused; a reprint replaces the old one
      await request().expect(409);
      const reprint = await request({
        reprintCause: 'LOST',
        notes: 'Lost on the bus',
      }).expect(201);
      expect(reprint.body.voucher).toMatchObject({
        number: 'INV-000001',
        amount: 500,
        status: 'PENDING',
      });
      const old = await browser.get(`${CARDS}/${id}`);
      expect(old.body.status).toBe('LOST');

      // Nothing can be printed before it is paid
      const reprintId = reprint.body.id as string;
      const queue = await browser.get(`${CARDS}?queue=printable`);
      expect(queue.body.total).toBe(0);
      await print(reprintId).expect(200, { changed: 0 });
      await browser
        .post(`${CARDS}/print-file`)
        .send({ ids: [reprintId] })
        .expect(409);

      const paid = await browser
        .post(`${VOUCHERS}/${reprint.body.voucher.id}/pay`)
        .send({ reference: 'SLIP-9' })
        .expect(200);
      expect(paid.body).toMatchObject({
        status: 'PAID',
        reference: 'SLIP-9',
        receivedByName: 'Test User',
      });
      await print(reprintId).expect(200, { changed: 1 });

      const history = await browser.get(`${CARDS}/${reprintId}/history`);
      expect(
        (history.body as { action: string; note: string }[]).map(
          ({ action, note }) => [action, note],
        ),
      ).toEqual([
        ['card.printed', null],
        ['card.paid', 'INV-000001, SLIP-9'],
        ['card.requested', 'Lost on the bus'],
      ]);
    });
  });

  describe('requests', () => {
    it('does not charge when the institution caused it, or for a free type', async () => {
      await cardAt('DELIVERED');
      const mistake = await request({ reprintCause: 'INSTITUTION' });
      expect(mistake.body.voucher).toBeNull();

      const free = await createCardType('Library');
      await harness.prisma.cardType.update({
        where: { id: free.id },
        data: { reprintFee: 0 },
      });
      await cardAt('DELIVERED', { cardTypeId: free.id }, 'FFFF');
      const reprint = await request({
        cardTypeId: free.id,
        reprintCause: 'DAMAGED',
      }).expect(201);
      expect(reprint.body.voucher).toBeNull();
    });

    it('keeps the fee of the day on the voucher', async () => {
      await cardAt('DELIVERED');
      const { body } = await request({ reprintCause: 'LOST' });
      await harness.prisma.cardType.update({
        where: { id: idCard.id },
        data: { reprintFee: 900 },
      });
      const card = await browser.get(`${CARDS}/${body.id}`);
      expect(card.body.voucher.amount).toBe(500);
    });

    it('allows one card of each type on its way, even when asked twice at once', async () => {
      const results = await Promise.all([request(), request(), request()]);
      expect(results.map(({ status }) => status).sort()).toEqual([
        201, 409, 409,
      ]);
      const library = await createCardType('Library');
      await request({ cardTypeId: library.id }).expect(201);
    });

    it('refuses blocked people, wrong types and pointless reprints', async () => {
      const noEarlier = await request({ reprintCause: 'LOST' }).expect(400);
      expect(noEarlier.body.error.fields).toHaveProperty('reprintCause');

      const other = await harness.createPersonType();
      const staffCard = await harness.prisma.cardType.create({
        data: { name: 'Staff', personTypeId: other.id },
      });
      await request({ cardTypeId: staffCard.id }).expect(400);

      await harness.prisma.person.update({
        where: { id: ada.id },
        data: { status: 'BLOCKED' },
      });
      await request().expect(409);
    });

    it('keeps a person who has cards', async () => {
      await cardAt('PENDING');
      const admin = await harness.signInWith(['person.delete']);
      const response = await admin.browser
        .delete(`/api/v1/people/${ada.id}`)
        .expect(409);
      expect(response.body.error.message).toContain('Block the person');
    });
  });

  describe('printing', () => {
    it('prints the most urgent first, then the oldest', async () => {
      const people = await Promise.all(
        ['Bo', 'Cy', 'Di'].map((name) =>
          createPerson(name, name.toUpperCase()),
        ),
      );
      await request({ personId: people[0].id });
      await request({ personId: people[1].id, priority: 'URGENT' });
      await request({ personId: people[2].id });
      const queue = await browser.get(`${CARDS}?queue=printable&sort=priority`);
      expect(
        (queue.body.items as { person: { fullName: string } }[]).map(
          ({ person }) => person.fullName,
        ),
      ).toEqual(['Cy', 'Bo', 'Di']);
    });

    it('puts cards in the file in the chosen order, and remembers it', async () => {
      const bo = await createPerson('Bo', 'CS-02');
      const first = await cardAt('PENDING');
      const second = await cardAt('PENDING', { personId: bo.id });
      const file = await browser
        .post(`${CARDS}/print-file`)
        .send({ ids: [second, first] })
        .expect(200);
      expect(file.headers['content-type']).toBe('application/pdf');
      const { html } = harness.printed[0];
      expect(html.indexOf('Bo')).toBeLessThan(html.indexOf('Ada Lovelace'));
      expect(html.match(/class="rfid-sheet"/g)).toHaveLength(2);

      const card = await browser.get(`${CARDS}/${first}`);
      expect(card.body).toMatchObject({ status: 'PENDING' });
      expect(card.body.downloadedAt).not.toBeNull();
    });

    it('asks for one design at a time, and for a design at all', async () => {
      const library = await createCardType('Library');
      const ids = [
        await cardAt('PENDING'),
        await cardAt('PENDING', { cardTypeId: library.id }),
      ];
      const mixed = await browser
        .post(`${CARDS}/print-file`)
        .send({ ids })
        .expect(409);
      expect(mixed.body.error.message).toContain('cards of one type');

      await harness.prisma.cardType.update({
        where: { id: library.id },
        data: { designId: null },
      });
      const none = await browser
        .post(`${CARDS}/print-file`)
        .send({ ids: [ids[1]] })
        .expect(409);
      expect(none.body.error.message).toContain('no design yet');
    });
  });

  describe('RFID numbers', () => {
    it('reads any notation, and names who has a used number', async () => {
      await cardAt('ASSIGNED', {}, '04:a2-1b 9f');
      const bo = await createPerson('Bo', 'CS-02');
      const second = await cardAt('PRINTED', { personId: bo.id });
      const used = await act(second, 'rfid', { rfidNumber: '04A21B9F' });
      expect(used.status).toBe(400);
      expect(used.body.error.fields.rfidNumber).toEqual([
        'Already used for Ada Lovelace (CS-01)',
      ]);
      await act(second, 'rfid', { rfidNumber: '04<' }).expect(400);

      for (const q of ['04:A2:1B:9F', '04a21b9f']) {
        const found = await browser.get(`${CARDS}?q=${encodeURIComponent(q)}`);
        expect(found.body.total).toBe(1);
      }
    });

    it('does not name a holder of another person type', async () => {
      await cardAt('ASSIGNED', {}, 'AAAA');
      const staff = await harness.createPersonType();
      const cardType = await harness.prisma.cardType.create({
        data: { name: 'Staff ID', personTypeId: staff.id },
      });
      const grace = await harness.prisma.person.create({
        data: {
          typeId: staff.id,
          fullName: 'Grace',
          identifier: 'E-1',
          customFields: {},
        },
      });
      const card = await harness.prisma.card.create({
        data: {
          cardNumber: '1',
          cardTypeId: cardType.id,
          personId: grace.id,
          status: 'PRINTED',
        },
      });
      const desk = await harness.signInWith([
        `card.assign:${staff.id}`,
        `card.read:${staff.id}`,
      ]);
      const { body } = await act(
        card.id,
        'rfid',
        { rfidNumber: 'AAAA' },
        desk.browser,
      ).expect(400);
      expect(body.error.fields.rfidNumber).toEqual([
        'Already used for someone else',
      ]);
    });

    it('gives a number to one card only, even at the same moment', async () => {
      const bo = await createPerson('Bo', 'CS-02');
      const ids = [
        await cardAt('PRINTED'),
        await cardAt('PRINTED', { personId: bo.id }),
      ];
      const results = await Promise.all(
        ids.map((id) => act(id, 'rfid', { rfidNumber: 'AAAA' })),
      );
      const statuses = results.map(({ status }) => status);
      expect(statuses.filter((status) => status === 200)).toHaveLength(1);
      expect(statuses.filter((status) => status >= 500)).toHaveLength(0);
    });
  });

  describe('delivery', () => {
    it('needs a number that matches the record', async () => {
      const id = await cardAt('ASSIGNED');
      const wrong = await act(id, 'deliver', {
        proof: 'identifier',
        value: 'CS-99',
      }).expect(400);
      expect(wrong.body.error.fields).toHaveProperty('value');
      await act(id, 'deliver', { proof: 'nationalId', value: '1' }).expect(400);
      await act(id, 'deliver', {
        proof: 'identifier',
        value: 'cs 01',
      }).expect(200);
    });
  });

  describe('steps', () => {
    it('refuses steps that do not fit, and says why', async () => {
      const id = await cardAt('PENDING');
      const response = await act(id, 'rfid', { rfidNumber: 'AAAA' });
      expect(response.status).toBe(409);
      expect(response.body.error.message).toContain('waiting to be printed');
      await act(id, 'lost').expect(409);
      await act(id, 'deliver', {
        proof: 'identifier',
        value: 'CS-01',
      }).expect(409);
    });

    it('lets one of two people take the same step', async () => {
      const id = await cardAt('ASSIGNED');
      const deliver = (): ReturnType<Browser['post']> =>
        act(id, 'deliver', { proof: 'identifier', value: 'CS-01' });
      const results = await Promise.all([deliver(), deliver()]);
      expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
      const log = await harness.prisma.auditLog.count({
        where: { action: 'card.delivered' },
      });
      expect(log).toBe(1);
    });

    it('cancels an unpaid reprint with its voucher, but not a paid one', async () => {
      await cardAt('DELIVERED');
      const first = await request({ reprintCause: 'LOST' });
      const cancelled = await act(first.body.id as string, 'cancel', {
        reason: 'Found it',
      }).expect(200);
      expect(cancelled.body).toMatchObject({
        status: 'CANCELLED',
        voucher: { status: 'CANCELLED' },
      });
      await browser
        .post(`${VOUCHERS}/${first.body.voucher.id}/pay`)
        .send({})
        .expect(409);

      const second = await request({ reprintCause: 'LOST' }).expect(201);
      await browser
        .post(`${VOUCHERS}/${second.body.voucher.id}/pay`)
        .send({})
        .expect(200);
      await act(second.body.id as string, 'cancel').expect(409);
    });

    it('corrects a wrong RFID number with a reason', async () => {
      const id = await cardAt('ASSIGNED', {}, 'WRONG1');
      await act(id, 'status', { status: 'PRINTED', reason: '' }).expect(400);
      const corrected = await act(id, 'status', {
        status: 'PRINTED',
        reason: 'Scanned the wrong card',
      }).expect(200);
      expect(corrected.body).toMatchObject({
        status: 'PRINTED',
        rfidNumber: null,
        assignedAt: null,
      });
      // A delivered card needs a number, which this one no longer has
      await act(id, 'status', { status: 'DELIVERED', reason: 'x' }).expect(400);
      await act(id, 'rfid', { rfidNumber: 'RIGHT1' }).expect(200);

      const history = await browser.get(`${CARDS}/${id}/history`);
      expect(
        (history.body as { note: string | null }[]).map(({ note }) => note),
      ).toContain(
        'ready for delivery → printed and waiting for an RFID number: Scanned the wrong card',
      );
    });
  });

  describe('payments', () => {
    it('lists by status and search, with the sum of all matches', async () => {
      await cardAt('DELIVERED');
      const bo = await createPerson('Bo Diddley', 'CS-02');
      await cardAt('DELIVERED', { personId: bo.id }, 'BBBB');
      await request({ reprintCause: 'LOST' });
      const second = await request({ personId: bo.id, reprintCause: 'LOST' });

      const list = async (query: string): Promise<[number, number]> => {
        const { body } = await browser.get(`${VOUCHERS}?${query}`).expect(200);
        return [body.total as number, body.totalAmount as number];
      };
      expect(await list('pageSize=1')).toEqual([2, 1000]);
      expect(await list('q=diddley')).toEqual([1, 500]);
      expect(await list('q=INV-000002')).toEqual([1, 500]);
      expect(await list('status=PAID')).toEqual([0, 0]);

      const pay = (): ReturnType<Browser['post']> =>
        browser.post(`${VOUCHERS}/${second.body.voucher.id}/pay`).send({});
      const results = await Promise.all([pay(), pay()]);
      expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
    });

    it('prints a voucher with the bank details', async () => {
      const admin = await harness.signInWith(['settings.manage']);
      await admin.browser
        .put('/api/v1/settings/payments')
        .send({
          currency: 'USD',
          bankName: 'First Bank',
          accountTitle: '',
          accountNumber: '12-34',
          iban: '',
          voucherDesignId: null,
        })
        .expect(200);
      await cardAt('DELIVERED');
      const { body } = await request({ reprintCause: 'LOST' });
      const path = `${VOUCHERS}/${body.voucher.id}/pdf`;
      const missing = await browser.get(path).expect(409);
      expect(missing.body.error.message).toContain('no voucher design');

      await harness.prisma.design.create({
        data: {
          name: 'Voucher',
          kind: 'VOUCHER',
          html: '<section>{{voucher.number}} {{voucher.currency}} {{voucher.amount}} {{bank.accountNumber}} {{fullName}}</section>',
          css: '',
          widthMm: 297,
          heightMm: 210,
          canvasWidth: 1123,
          version: randomUUID(),
        },
      });
      const file = await browser.get(path).expect(200);
      expect(file.headers['content-disposition']).toContain('INV-000001.pdf');
      expect(harness.printed.at(-1)?.html).toContain(
        'INV-000001 USD 500 12-34 Ada Lovelace',
      );
      const stranger = await harness.signInWith(['card.read']);
      await stranger.browser.get(path).expect(403);
    });
  });

  describe('access', () => {
    it.each([
      ['card.request', 'POST', ''],
      ['card.print', 'POST', '/printed'],
    ])('needs %s for %s /cards%s', async (missing, _method, path) => {
      const others = EVERYTHING.filter((permission) => permission !== missing);
      const limited = await harness.signInWith(others);
      await limited.browser.post(`${CARDS}${path}`).send({}).expect(403);
    });

    it('keeps a role limited to one person type to its cards', async () => {
      const id = await cardAt('PENDING');
      const staff = await harness.createPersonType();
      const hr = await harness.signInWith(
        EVERYTHING.map((permission) => `${permission}:${staff.id}`),
      );
      const list = await hr.browser.get(CARDS).expect(200);
      expect(list.body.total).toBe(0);
      await hr.browser.get(`${CARDS}/${id}`).expect(403);
      await hr.browser.get(`${CARDS}/${id}/history`).expect(403);
      for (const action of ['printed', 'print-file']) {
        await hr.browser
          .post(`${CARDS}/${action}`)
          .send({ ids: [id] })
          .expect(403);
      }
      await act(id, 'rfid', { rfidNumber: 'AAAA' }, hr.browser).expect(403);
      await act(id, 'cancel', {}, hr.browser).expect(403);
      await act(
        id,
        'status',
        { status: 'LOST', reason: 'x' },
        hr.browser,
      ).expect(403);
      await hr.browser
        .post(CARDS)
        .send({ personId: ada.id, cardTypeId: idCard.id, priority: 'LOW' })
        .expect(403);
    });
  });

  describe('validity', () => {
    it('keeps a card within the session, and uses it at the gate', async () => {
      const session = await harness.prisma.academicSession.create({
        data: { name: '2025-2029' },
      });
      const grace = await createPerson('Grace Hopper', 'CS-02', {
        sessionId: session.id,
      });
      const ask = (validTill: string): ReturnType<Browser['post']> =>
        request({ personId: grace.id, validTill });
      const late = await ask('2030-01-01').expect(400);
      expect(late.body.error.fields.validTill[0]).toContain('31/12/2029');
      await ask('2020-01-01').expect(400);
      const { body } = await ask('2029-12-31').expect(201);
      expect(body.validTill).toBe('2029-12-31');
    });

    it('lasts until the session ends when no date is given', async () => {
      const session = await harness.prisma.academicSession.create({
        data: { name: '2026-2030' },
      });
      const grace = await createPerson('Grace Hopper', 'CS-02', {
        sessionId: session.id,
      });
      const { body } = await request({ personId: grace.id }).expect(201);
      expect(body.validTill).toBe('2030-12-31');
      // Without a session, it has no end
      expect((await request().expect(201)).body.validTill).toBeNull();
    });

    it('shows a card past its date as expired, and replaces it for a fee', async () => {
      const id = await cardAt('DELIVERED');
      await harness.prisma.card.update({
        where: { id },
        data: { validTill: new Date('2020-01-01') },
      });
      const PEOPLE = `/api/v1/people?typeId=${students.id}`;
      // The card tests sign in without access to the people lists
      const { browser: reader } = await harness.signInWith([
        'person.read',
        'card.read',
      ]);
      const list = await reader.get(PEOPLE).expect(200);
      expect(list.body.items[0].cardStatus).toBe('EXPIRED');
      const expired = await reader.get(`${PEOPLE}&card=EXPIRED`).expect(200);
      expect(expired.body.total).toBe(1);

      const reprint = await request({ reprintCause: 'EXPIRED' }).expect(201);
      expect(reprint.body.voucher).toMatchObject({ amount: 500 });
    });

    it('hides the card status from those who may not see cards', async () => {
      await cardAt('PENDING');
      const reader = await harness.signInWith(['person.read']);
      const { body } = await reader.browser
        .get(`/api/v1/people/${ada.id}`)
        .expect(200);
      expect(body.cardStatus).toBeNull();
    });
  });

  describe('bulk requests', () => {
    it('requests for each one it can, and says why not for the others', async () => {
      const grace = await createPerson('Grace Hopper', 'CS-02');
      const blocked = await createPerson('Alan Turing', 'CS-03', {
        status: 'BLOCKED',
      });
      await cardAt('PENDING');
      const { body } = await browser
        .post(`${CARDS}/bulk`)
        .send({
          personIds: [ada.id, grace.id, blocked.id],
          cardTypeId: idCard.id,
          priority: 'NORMAL',
          validTill: '2030-06-30',
        })
        .expect(200);
      expect(body.requested).toBe(1);
      expect(body.problems).toEqual([
        expect.objectContaining({ personId: ada.id, fullName: 'Ada Lovelace' }),
        expect.objectContaining({
          personId: blocked.id,
          message: expect.stringContaining('blocked'),
        }),
      ]);
      const other = await harness.signInWith(['card.read']);
      await other.browser
        .post(`${CARDS}/bulk`)
        .send({
          personIds: [grace.id],
          cardTypeId: idCard.id,
          priority: 'NORMAL',
          validTill: '2030-06-30',
        })
        .expect(403);
    });
  });

  describe('news and queues', () => {
    const notificationsOf = async (by: Browser): Promise<object[]> =>
      (await by.get('/api/v1/notifications').expect(200)).body
        .items as object[];

    it('counts waiting cards, for the types someone may handle', async () => {
      await cardAt('PENDING');
      const QUEUES = `${CARDS}/queues`;
      expect((await browser.get(QUEUES).expect(200)).body).toEqual({
        print: 1,
        assign: 0,
        deliver: 0,
        pay: 0,
      });
      const other = await harness.createPersonType();
      const limited = await harness.signInWith([`card.print:${other.id}`]);
      expect((await limited.browser.get(QUEUES)).body.print).toBe(0);
    });

    it('tells the requester that a card is ready, and not the one who did it', async () => {
      const id = await cardAt('PRINTED');
      const desk = await harness.signInWith(['card.assign']);
      await act(id, 'rfid', { rfidNumber: 'AAAA' }, desk.browser).expect(200);
      expect(await notificationsOf(browser)).toMatchObject([
        { kind: 'CARD_READY', subject: 'Ada Lovelace', entityId: id },
      ]);
      expect(await notificationsOf(desk.browser)).toEqual([]);
    });

    it('tells the printers about an urgent card once it can be printed', async () => {
      const printer = await harness.signInWith(['card.print']);
      await cardAt('DELIVERED');
      const { body } = await request({
        priority: 'URGENT',
        reprintCause: 'LOST',
      }).expect(201);
      expect(await notificationsOf(printer.browser)).toEqual([]);
      await browser
        .post(`${VOUCHERS}/${body.voucher.id}/pay`)
        .send({ reference: '' })
        .expect(200);
      expect(await notificationsOf(printer.browser)).toMatchObject([
        { kind: 'URGENT_CARD', entityId: body.id },
      ]);
    });
  });

  describe('card types', () => {
    const TYPES = '/api/v1/card-types';

    it('creates one, and protects it once there are cards', async () => {
      const admin = await harness.signInWith(['design.manage']);
      const voucher = await harness.prisma.design.create({
        data: {
          name: 'V',
          kind: 'VOUCHER',
          html: '',
          css: '',
          widthMm: 1,
          heightMm: 1,
          canvasWidth: 1,
          version: randomUUID(),
        },
      });
      const body = {
        name: 'Gym',
        personTypeId: students.id,
        designId: idCard.designId,
        reprintFee: 99.5,
        isActive: true,
      };
      await admin.browser
        .post(TYPES)
        .send({ ...body, designId: voucher.id })
        .expect(400);
      const created = await admin.browser.post(TYPES).send(body).expect(201);
      expect(created.body).toMatchObject({
        reprintFee: 99.5,
        designName: 'Student ID',
      });

      const cardTypeId = created.body.id as string;
      await cardAt('PENDING', { cardTypeId });
      await admin.browser.delete(`${TYPES}/${cardTypeId}`).expect(409);
      const staff = await harness.createPersonType();
      await admin.browser
        .put(`${TYPES}/${cardTypeId}`)
        .send({ ...body, personTypeId: staff.id })
        .expect(400);
    });
  });

  (isGotenbergUp ? it : it.skip)(
    'prints real cards at their exact size',
    async () => {
      const ids = [await cardAt('PENDING')];
      const real = await Harness.start({ realPdf: true });
      try {
        const printer = await real.signInWith(['card.print']);
        const file = await printer.browser
          .post(`${CARDS}/print-file`)
          .send({ ids })
          .responseType('blob')
          .expect(200);
        const pdf = (file.body as Buffer).toString('latin1');
        expect(pdf.startsWith('%PDF-')).toBe(true);
        expect(pdf.match(/\/Type\s*\/Page\b/g)).toHaveLength(1);
        const [, width, height] = /\/MediaBox\s*\[0 0 ([\d.]+) ([\d.]+)\]/.exec(
          pdf,
        )!;
        // 54 x 85.6 mm in points
        expect(Number(width)).toBeCloseTo(153, 0);
        expect(Number(height)).toBeCloseTo(242.6, 0);
      } finally {
        await real.app.close();
      }
    },
  );
});
