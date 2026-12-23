import sharp from 'sharp';
import type { Card, CardType, Person } from '../generated/prisma/client';
import { CardEmailsService } from '../src/modules/cards/card-emails.service';
import { Browser, Harness, ORIGIN } from './harness';

const MY = '/api/v1/my';
const PHOTOS = '/api/v1/photo-submissions';
const EMAIL = 'ada@example.com';

describe('self-service portal', () => {
  let harness: Harness;
  let idCard: CardType;
  let typeId: string;
  let ada: Person;
  let card: Card;
  /** Another one for each test, because tries are limited for each number. */
  let adaId: string;
  let testCount = 0;

  beforeAll(async () => {
    harness = await Harness.start();
  });
  beforeEach(async () => {
    await harness.reset();
    typeId = (await harness.createPersonType({ hasPortal: true })).id;
    idCard = await harness.prisma.cardType.create({
      data: { name: 'Student ID', personTypeId: typeId, reprintFee: 500 },
    });
    testCount += 1;
    adaId = `AB-${testCount}`;
    ada = await createPerson(adaId, EMAIL);
    card = await createCard(ada);
  });
  afterAll(() => harness.app.close());

  const createPerson = (identifier: string, email: string): Promise<Person> =>
    harness.prisma.person.create({
      data: {
        typeId,
        fullName: `Person ${identifier}`,
        identifier,
        email,
        customFields: {},
      },
    });
  const createCard = (person: Person): Promise<Card> =>
    harness.prisma.card.create({
      data: {
        cardNumber: `N-${person.identifier}`,
        rfidNumber: `R${person.identifier.replace('-', '')}`,
        personId: person.id,
        cardTypeId: idCard.id,
        status: 'DELIVERED',
      },
    });
  const askCode = (
    browser: Browser,
    identifier = adaId.toLowerCase(),
    email = 'Ada@Example.com',
  ): ReturnType<Browser['post']> =>
    browser.post(`${MY}/sign-in`).send({ identifier, email });
  const signIn = async (): Promise<Browser> => {
    const browser = harness.browser();
    await askCode(browser).expect(200);
    const otp = harness.lastCode();
    await browser.post(`${MY}/verify-code`).send({ otp }).expect(204);
    return browser;
  };
  const photo = (): Promise<Buffer> =>
    sharp({
      create: { width: 300, height: 300, channels: 3, background: '#0a0' },
    })
      .jpeg()
      .toBuffer();

  describe('signing in', () => {
    it('needs the ID number and the email on record', async () => {
      const browser = await signIn();
      const { body } = await browser.get(MY).expect(200);
      expect(body).toMatchObject({ identifier: adaId, isBlocked: false });
      expect(body.cards).toHaveLength(1);
      await browser.post(`${MY}/sign-out`).expect(204);
      await browser.get(MY).expect(401);
    });

    it('sends a code only when the ID number and email belong together', async () => {
      const refused = async (
        identifier: string,
        email: string,
      ): Promise<unknown> => {
        const response = await askCode(harness.browser(), identifier, email);
        expect(response.status).toBe(400);
        return response.body.error.fields;
      };
      expect(await refused('CS-99', EMAIL)).toEqual({
        identifier: ['This ID number does not exist'],
      });
      expect(await refused(adaId, 'eve@example.com')).toEqual({
        email: ['This is not the email on record for this ID number'],
      });
      await harness.prisma.person.update({
        where: { id: ada.id },
        data: { email: null },
      });
      expect(await refused(adaId, EMAIL)).toHaveProperty('email');
      expect(harness.sentMail).toHaveLength(0);
    });

    it('waits between codes, but not after a failed email', async () => {
      harness.mailError = new Error('down');
      expect((await askCode(harness.browser())).status).toBeGreaterThan(499);
      harness.mailError = null;
      await askCode(harness.browser()).expect(200);
      await askCode(harness.browser()).expect(429);
    });

    it('limits guessing at the email of one ID number', async () => {
      const statuses: number[] = [];
      for (let tries = 0; tries < 21; tries += 1) {
        const email = `guess${tries}@example.com`;
        const { status } = await askCode(harness.browser(), 'CS-77', email);
        statuses.push(status);
      }
      expect(statuses.slice(0, 20)).toEqual(Array(20).fill(400));
      expect(statuses[20]).toBe(429);
    });

    it('allows five guesses for each code', async () => {
      const browser = harness.browser();
      await askCode(browser).expect(200);
      const otp = harness.lastCode();
      const wrong = otp === '000000' ? '111111' : '000000';
      for (let tries = 0; tries < 5; tries += 1) {
        await browser.post(`${MY}/verify-code`).send({ otp: wrong });
      }
      const late = await browser.post(`${MY}/verify-code`).send({ otp });
      expect(late.body.error.code).toBe('OTP_EXPIRED');
    });

    it('sends no code while the portal is off, and ends sessions', async () => {
      const browser = await signIn();
      await harness.prisma.personType.update({
        where: { id: typeId },
        data: { hasPortal: false },
      });
      await browser.get(MY).expect(401);
      await askCode(harness.browser()).expect(400);
      expect(harness.sentMail).toHaveLength(1);
    });

    it('ends the session when staff change the email', async () => {
      const browser = await signIn();
      await harness.prisma.person.update({
        where: { id: ada.id },
        data: { email: 'new@example.com' },
      });
      await browser.get(MY).expect(401);
    });

    it('keeps cardholders and staff apart', async () => {
      const cardholder = await signIn();
      await cardholder.get('/api/v1/auth/me').expect(401);
      await cardholder.get('/api/v1/people').expect(401);
      const staff = await harness.signInWith(['person.read']);
      await staff.browser.get(MY).expect(401);
    });
  });

  describe('cards', () => {
    it('stops a lost card and says who reported it', async () => {
      const browser = await signIn();
      const { body } = await browser
        .post(`${MY}/cards/${card.id}/lost`)
        .expect(200);
      expect(body.cards[0]).toMatchObject({
        status: 'LOST',
        reprintCauses: ['LOST'],
      });
      const staff = await harness.signInWith(['card.read']);
      const history = await staff.browser.get(
        `/api/v1/cards/${card.id}/history`,
      );
      expect(history.body[0]).toMatchObject({
        action: 'card.lost',
        actorName: 'Cardholder',
      });
    });

    it('requests one reprint, with a fee, that stops the old card', async () => {
      const browser = await signIn();
      const request = (cause: string): ReturnType<Browser['post']> =>
        browser.post(`${MY}/cards/${card.id}/reprint`).send({ cause });
      // Free reprints are up to staff, and this card has not expired
      await request('INSTITUTION').expect(400);
      await request('EXPIRED').expect(409);
      const { body } = await request('DAMAGED').expect(200);
      expect(body.cards).toMatchObject([
        {
          status: 'PENDING',
          isCurrent: true,
          reprintCauses: [],
          voucher: { status: 'PENDING', amount: 500 },
        },
        { id: card.id, status: 'LOST', isCurrent: false, reprintCauses: [] },
      ]);
      await request('LOST').expect(409);
    });

    it('says why staff cancelled a request, until there is a new one', async () => {
      const browser = await signIn();
      const request = async (cause: string): Promise<string> => {
        const { body } = await browser
          .post(`${MY}/cards/${card.id}/reprint`)
          .send({ cause })
          .expect(200);
        expect(body.cancelledRequests).toEqual([]);
        return body.cards[0].id as string;
      };
      const id = await request('DAMAGED');
      const staff = await harness.signInWith(['card.read', 'card.request']);
      await staff.browser
        .post(`/api/v1/cards/${id}/cancel`)
        .send({ reason: 'Not paid in time' })
        .expect(200);
      const { body } = await browser.get(MY).expect(200);
      expect(body.cancelledRequests).toMatchObject([
        { id, cardTypeName: 'Student ID', reason: 'Not paid in time' },
      ]);
      expect(body.cards).toHaveLength(1);
      await request('LOST');
    });

    it('lets a blocked person report a loss, but not request a card', async () => {
      const browser = await signIn();
      await harness.prisma.person.update({
        where: { id: ada.id },
        data: { status: 'BLOCKED' },
      });
      await browser
        .post(`${MY}/cards/${card.id}/reprint`)
        .send({ cause: 'LOST' })
        .expect(409);
      await browser
        .put(`${MY}/photo`)
        .attach('file', await photo(), 'a.jpg')
        .expect(409);
      await browser.post(`${MY}/cards/${card.id}/lost`).expect(200);
    });

    it('does not reach the cards and vouchers of others', async () => {
      const other = await createCard(await createPerson('CS-02', 'b@b.com'));
      const voucher = await harness.prisma.voucher.create({
        data: { cardId: other.id, amount: 500, currency: 'PKR' },
      });
      const browser = await signIn();
      await browser.post(`${MY}/cards/${other.id}/lost`).expect(404);
      await browser
        .post(`${MY}/cards/${other.id}/reprint`)
        .send({ cause: 'LOST' })
        .expect(404);
      await browser.get(`${MY}/vouchers/${voucher.id}/pdf`).expect(404);
      const { status } = await harness.prisma.card.findUniqueOrThrow({
        where: { id: other.id },
      });
      expect(status).toBe('DELIVERED');
    });
  });

  describe('emails about a card', () => {
    let seen = 0;
    beforeEach(() => {
      seen = 0;
    });
    /** Emails about cards since the last call, whoever sent them: the timer runs too. */
    const send = async (): Promise<string[]> => {
      await harness.app.get(CardEmailsService).sendWaiting();
      const texts = harness.sentMail
        .map(({ text }) => text)
        .filter((text) => !text.includes('Code: '));
      const fresh = texts.slice(seen);
      seen = texts.length;
      return fresh;
    };

    it('tells the cardholder about each step', async () => {
      const browser = await signIn();
      const { body } = await browser
        .post(`${MY}/cards/${card.id}/reprint`)
        .send({ cause: 'DAMAGED' })
        .expect(200);
      const { id, voucher } = body.cards[0] as {
        id: string;
        voucher: { id: string };
      };
      // One email, although the old card was stopped as well
      expect(await send()).toEqual([expect.stringContaining('Rs. 500')]);

      const staff = await harness.signInWith([
        'payment.manage',
        'card.print',
        'card.read',
        'card.assign',
        'card.override',
      ]);
      await staff.browser
        .post(`/api/v1/vouchers/${voucher.id}/pay`)
        .send({})
        .expect(200);
      expect(await send()).toEqual([expect.stringContaining('payment')]);
      await staff.browser
        .post('/api/v1/cards/printed')
        .send({ ids: [id] })
        .expect(200);
      expect(await send()).toEqual([expect.stringContaining('is printed')]);
      await staff.browser
        .post(`/api/v1/cards/${id}/rfid`)
        .send({ rfidNumber: '04A21B9F' })
        .expect(200);
      expect(await send()).toEqual([expect.stringContaining('collect it')]);
      expect(await send()).toEqual([]);
    });

    it('tries again later when an email fails', async () => {
      const browser = await signIn();
      harness.mailError = new Error('down');
      await browser.post(`${MY}/cards/${card.id}/lost`).expect(200);
      expect(await send()).toEqual([]);
      harness.mailError = null;
      expect(await send()).toEqual([]);
      await harness.prisma.cardEmail.updateMany({
        data: { sendAt: new Date(0) },
      });
      expect(await send()).toEqual([expect.stringContaining('lost')]);
    });

    it('sends none while the portal is off', async () => {
      const browser = await signIn();
      await browser.post(`${MY}/cards/${card.id}/lost`).expect(200);
      await harness.prisma.personType.update({
        where: { id: typeId },
        data: { hasPortal: false },
      });
      expect(await send()).toEqual([]);
      expect(await harness.prisma.cardEmail.count()).toBe(0);
    });
  });

  describe('photos', () => {
    const send = async (browser: Browser): Promise<string> => {
      const { body } = await browser
        .put(`${MY}/photo`)
        .attach('file', await photo(), 'a.jpg')
        .expect(200);
      return body.photo.waitingVersion as string;
    };

    it('uses a new photo only after approval', async () => {
      const staff = await harness.signInWith(['person.manage']);
      const browser = await signIn();
      const first = await send(browser);
      const second = await send(browser);
      const news = await staff.browser.get('/api/v1/notifications');
      expect(news.body.items[0]).toMatchObject({ kind: 'PHOTO_SUBMITTED' });

      const list = await staff.browser.get(PHOTOS).expect(200);
      expect(list.body).toMatchObject({
        total: 1,
        items: [
          { version: second, person: { id: ada.id, photoVersion: null } },
        ],
      });
      await staff.browser.get(`${PHOTOS}/${ada.id}/photo`).expect(200);
      await browser.get(`${MY}/photo`).expect(404);

      const approve = (version: string): ReturnType<Browser['post']> =>
        staff.browser.post(`${PHOTOS}/${ada.id}/approve`).send({ version });
      // Not one that was replaced after the page was loaded
      await approve(first).expect(409);
      await approve(second).expect(204);
      const { body } = await browser.get(MY);
      expect(body.photo).toEqual({
        version: second,
        waitingVersion: null,
        refusedReason: null,
      });
      await browser.get(`${MY}/photo`).expect(200);
    });

    it('tells the cardholder why a photo was refused', async () => {
      const staff = await harness.signInWith(['person.manage']);
      const browser = await signIn();
      const version = await send(browser);
      const sent = harness.sentMail.length;
      const refuse = (reason: string): ReturnType<Browser['post']> =>
        staff.browser
          .post(`${PHOTOS}/${ada.id}/refuse`)
          .send({ version, reason });
      await refuse(' ').expect(400);
      await refuse('Too dark').expect(204);
      const { body } = await browser.get(MY);
      expect(body.photo).toMatchObject({
        waitingVersion: null,
        refusedReason: 'Too dark',
      });
      for (let tries = 0; tries < 100; tries += 1) {
        if (harness.sentMail.length > sent) break;
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      expect(harness.sentMail.at(-1)).toMatchObject({ to: EMAIL });
      expect(harness.sentMail.at(-1)?.text).toContain(`${ORIGIN}/my`);
    });

    it('is only for staff who manage people of this type', async () => {
      await send(await signIn());
      const other = await harness.createPersonType();
      const staff = await harness.signInWith([`person.manage:${other.id}`]);
      const list = await staff.browser.get(PHOTOS).expect(200);
      expect(list.body.total).toBe(0);
      await staff.browser.get(`${PHOTOS}/${ada.id}/photo`).expect(403);
    });
  });
});
