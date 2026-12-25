import { randomUUID } from 'node:crypto';
import type {
  CardType,
  Person,
  PersonType,
  Prisma,
} from '../generated/prisma/client';
import { today, toDbDate } from '../src/common/dates';
import { Browser, Harness } from './harness';

const DAY = '/api/v1/reports/attendance/day';
const PERIOD = '/api/v1/reports/attendance/period';
const SCHEDULES = '/api/v1/attendance-schedules';
const HOLIDAYS = '/api/v1/holidays';
/** A Monday. Tests run as Asia/Karachi, five hours ahead of UTC. */
const MONDAY = '2026-01-05';
const LONG_AGO = new Date('2025-12-01T00:00:00Z');

describe('attendance', () => {
  let harness: Harness;
  let students: PersonType;
  let idCard: CardType;

  beforeAll(async () => {
    harness = await Harness.start();
  });
  beforeEach(async () => {
    await harness.reset();
    students = await harness.createPersonType();
    idCard = await createCardType(students);
  });
  afterAll(() => harness.app.close());

  const createCardType = (type: PersonType): Promise<CardType> =>
    harness.prisma.cardType.create({
      data: { name: randomUUID(), personTypeId: type.id },
    });
  /** Monday to Friday from 09:00, with 15 minutes of grace. */
  const createHours = (
    data: Partial<Prisma.AttendanceScheduleUncheckedCreateInput> = {},
  ): Promise<unknown> =>
    harness.prisma.attendanceSchedule.create({
      data: {
        typeId: students.id,
        startsOn: toDbDate(MONDAY),
        weekdays: [1, 2, 3, 4, 5],
        startTime: '09:00',
        graceMinutes: 15,
        ...data,
      },
    });
  const createPerson = (
    fullName: string,
    data: Partial<Person> = {},
  ): Promise<Person> =>
    harness.prisma.person.create({
      data: {
        fullName,
        identifier: randomUUID().slice(0, 8).toUpperCase(),
        typeId: students.id,
        createdAt: LONG_AGO,
        ...data,
        customFields: {},
      },
    });
  /** Someone with a card that was handed over long ago. */
  const createHolder = async (
    fullName: string,
    data: Partial<Person> = {},
    card: Partial<Prisma.CardUncheckedCreateInput> = {},
  ): Promise<Person> => {
    const person = await createPerson(fullName, data);
    await harness.prisma.card.create({
      data: {
        cardNumber: randomUUID(),
        personId: person.id,
        cardTypeId: idCard.id,
        status: 'DELIVERED',
        deliveredAt: LONG_AGO,
        ...card,
      },
    });
    return person;
  };
  const scan = (
    person: Person,
    time: string,
    data: Partial<Prisma.ScanUncheckedCreateInput> = {},
  ): Promise<unknown> =>
    harness.prisma.scan.create({
      data: {
        personId: person.id,
        rfidNumber: 'AAAA',
        result: 'VALID',
        createdAt: new Date(time),
        ...data,
      },
    });
  const statusesOn = async (
    browser: Browser,
    date: string,
  ): Promise<Record<string, string>> => {
    const { body } = await browser
      .get(`${DAY}?date=${date}&pageSize=100`)
      .expect(200);
    const rows = body.items as { fullName: string; status: string }[];
    return Object.fromEntries(rows.map((row) => [row.fullName, row.status]));
  };

  it('decides by the first allowed scan of the day', async () => {
    await createHours();
    await scan(await createHolder('Last minute'), '2026-01-05T04:15:59Z');
    await scan(await createHolder('Too late'), '2026-01-05T04:16:00Z');
    // 00:30 in Karachi, but still Sunday in UTC
    await scan(await createHolder('After midnight'), '2026-01-04T19:30:00Z');
    const forgot = await createHolder('Forgot to scan out');
    await scan(forgot, '2026-01-05T03:50:00Z', { direction: 'EXIT' });
    await scan(forgot, '2026-01-05T12:00:00Z', { direction: 'ENTRY' });
    await scan(await createHolder('Only left'), '2026-01-05T12:00:00Z', {
      direction: 'EXIT',
    });
    await scan(await createHolder('Refused'), '2026-01-05T04:00:00Z', {
      result: 'NOT_DELIVERED',
    });
    await createHolder('Stayed away');
    await createHolder('Blocked', { status: 'BLOCKED' });
    await createPerson('Without a card');
    await createHolder('Expired', {}, { validTill: toDbDate('2026-01-04') });
    await createHolder('Last valid day', {}, { validTill: toDbDate(MONDAY) });
    await createHolder(
      'Lost it before',
      {},
      { status: 'LOST', closedAt: new Date('2026-01-03T00:00:00Z') },
    );
    await createHolder('Added later', {
      createdAt: new Date('2026-01-06T04:00:00Z'),
    });
    const { browser } = await harness.signInWith(['report.read']);
    expect(await statusesOn(browser, MONDAY)).toEqual({
      'Last minute': 'PRESENT',
      'Too late': 'LATE',
      'After midnight': 'PRESENT',
      'Forgot to scan out': 'PRESENT',
      'Only left': 'UNCLEAR',
      Refused: 'ABSENT',
      'Stayed away': 'ABSENT',
      Blocked: 'BLOCKED',
      'Without a card': 'NO_CARD',
      Expired: 'NO_CARD',
      'Last valid day': 'ABSENT',
      'Lost it before': 'NO_CARD',
    });

    const late = await browser.get(`${DAY}?date=${MONDAY}&status=LATE`);
    expect(late.body).toMatchObject({
      total: 1,
      items: [{ fullName: 'Too late', firstAt: '2026-01-05T04:16:00.000Z' }],
    });
    // The counts do not depend on the status that was chosen
    expect(late.body.counts).toContainEqual({ status: 'ABSENT', count: 3 });
  });

  it('knows days off, and keeps the hours of each time', async () => {
    await createHours();
    await createHours({
      startsOn: toDbDate('2026-01-12'),
      startTime: '10:00',
    });
    await harness.prisma.holiday.create({
      data: {
        name: 'Founders day',
        startsOn: toDbDate('2026-01-07'),
        endsOn: toDbDate('2026-01-07'),
      },
    });
    const ada = await createHolder('Ada');
    const grace = await createHolder('Grace');
    await scan(ada, '2026-01-05T04:30:00Z');
    await scan(grace, '2026-01-08T04:00:00Z');
    await scan(grace, '2026-01-09T04:00:00Z');
    await scan(ada, '2026-01-10T07:00:00Z');
    await scan(ada, '2026-01-12T04:30:00Z');
    const { browser } = await harness.signInWith(['report.read']);
    const period = 'from=2026-01-01&to=2026-01-12';
    const { body } = await browser
      .get(`/api/v1/reports/attendance/people/${ada.id}?${period}`)
      .expect(200);
    const days = body as { date: string; status: string }[];
    expect(days.map(({ date, status }) => [date.slice(8), status])).toEqual([
      ['12', 'PRESENT'],
      ['11', 'DAY_OFF'],
      ['10', 'PRESENT'],
      ['09', 'ABSENT'],
      ['08', 'ABSENT'],
      ['07', 'DAY_OFF'],
      // Nobody was scanned at all
      ['06', 'NO_DATA'],
      ['05', 'LATE'],
    ]);

    // Coming in on a day off is not counted
    const totals = await browser
      .get(`${PERIOD}?${period}&sort=fullName&order=asc`)
      .expect(200);
    expect(totals.body.items).toMatchObject([
      { fullName: 'Ada', present: 1, late: 1, absent: 2, notCounted: 1 },
      { fullName: 'Grace', present: 2, late: 0, absent: 2, notCounted: 1 },
    ]);
    await browser.get(`${PERIOD}?from=2025-01-01&to=2026-01-01`).expect(400);
  });

  it('calls nobody absent today while they are still in time', async () => {
    await createHours({
      weekdays: [1, 2, 3, 4, 5, 6, 7],
      startTime: '23:59',
      graceMinutes: 0,
    });
    await createHolder('Ada');
    const { browser } = await harness.signInWith(['report.read']);
    expect(await statusesOn(browser, today())).toEqual({ Ada: 'NOT_IN' });
    expect(await statusesOn(browser, '2199-01-01')).toEqual({});
  });

  it('has no data for days whose scans were deleted', async () => {
    await createHours();
    await scan(await createHolder('Ada'), '2026-01-05T04:00:00Z');
    await harness.prisma.setting.create({
      data: { key: 'gate', value: { keepScansMonths: 3 } },
    });
    const { browser } = await harness.signInWith(['report.read']);
    expect(await statusesOn(browser, MONDAY)).toEqual({ Ada: 'NO_DATA' });
  });

  it('is kept only with working hours, and only shown for permitted types', async () => {
    const ada = await createHolder('Ada');
    await scan(ada, '2026-01-05T04:00:00Z');
    const all = await harness.signInWith(['report.read', 'data.export']);
    expect(await statusesOn(all.browser, MONDAY)).toEqual({});
    await createHours();
    expect(await statusesOn(all.browser, MONDAY)).toEqual({ Ada: 'PRESENT' });
    const file = await all.browser
      .get(`${DAY}/export/csv?date=${MONDAY}`)
      .responseType('blob')
      .expect(200);
    expect((file.body as Buffer).toString('utf8')).toContain(
      'Present,2026-01-05 09:00',
    );
    await all.browser
      .get(`${PERIOD}/export/xlsx?from=${MONDAY}&to=${MONDAY}`)
      .expect(200);

    const other = await harness.createPersonType();
    const limited = await harness.signInWith([`report.read:${other.id}`]);
    expect(await statusesOn(limited.browser, MONDAY)).toEqual({});
    await limited.browser
      .get(
        `/api/v1/reports/attendance/people/${ada.id}?from=${MONDAY}&to=${MONDAY}`,
      )
      .expect(403);
    await limited.browser.get(`${DAY}/export/csv?date=${MONDAY}`).expect(403);
  });

  it('lets those who manage person types set hours and holidays', async () => {
    const { browser } = await harness.signInWith(['person_type.manage']);
    const hours = {
      typeId: students.id,
      startsOn: MONDAY,
      weekdays: [5, 1],
      startTime: '08:30',
      graceMinutes: 10,
    };
    const { body } = await browser.post(SCHEDULES).send(hours).expect(201);
    expect(body).toEqual({ ...hours, id: body.id, weekdays: [1, 5] });
    const twice = await browser.post(SCHEDULES).send(hours).expect(409);
    expect(twice.body.error.fields).toHaveProperty('startsOn');
    for (const wrong of [
      { startTime: '24:00' },
      { weekdays: [8] },
      { graceMinutes: -1 },
      { typeId: randomUUID() },
    ]) {
      await browser
        .post(SCHEDULES)
        .send({ ...hours, startsOn: '2026-02-01', ...wrong })
        .expect(400);
    }
    await browser
      .put(`${SCHEDULES}/${body.id}`)
      .send({ ...hours, weekdays: [] })
      .expect(200);
    expect((await browser.get(SCHEDULES)).body).toMatchObject([
      { startsOn: MONDAY, weekdays: [] },
    ]);
    await browser.delete(`${SCHEDULES}/${body.id}`).expect(204);
    await browser.delete(`${SCHEDULES}/${body.id}`).expect(404);

    const eid = { name: 'Eid', startsOn: '2026-03-20', endsOn: '2026-03-22' };
    const holiday = await browser.post(HOLIDAYS).send(eid).expect(201);
    expect((await browser.get(HOLIDAYS)).body).toEqual([holiday.body]);
    await browser
      .put(`${HOLIDAYS}/${holiday.body.id}`)
      .send({ ...eid, endsOn: '2026-03-19' })
      .expect(400);
    await browser.delete(`${HOLIDAYS}/${holiday.body.id}`).expect(204);
    expect(
      await harness.prisma.auditLog.count({
        where: { entityType: { in: ['attendance_schedule', 'holiday'] } },
      }),
    ).toBe(5);

    const reader = await harness.signInWith(['report.read']);
    await reader.browser.get(SCHEDULES).expect(403);
    await reader.browser.post(HOLIDAYS).send(eid).expect(403);
  });
});
