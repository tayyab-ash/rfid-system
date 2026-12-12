import { readSheet } from 'read-excel-file/node';
import sharp from 'sharp';
import type { PersonType } from '../generated/prisma/client';
import { writeSpreadsheet } from '../src/modules/imports/spreadsheet';
import { Browser, Harness } from './harness';
import { makeZip } from './zip';

const IMPORTS = '/api/v1/imports';

describe('imports', () => {
  let harness: Harness;
  let browser: Browser;
  let type: PersonType;

  beforeAll(async () => {
    harness = await Harness.start();
  });
  beforeEach(async () => {
    await harness.reset();
    type = await harness.createPersonType({ name: 'Student' });
    await harness.prisma.department.create({
      data: { name: 'Computing', code: 'DCI' },
    });
    ({ browser } = await harness.signInWith([
      `person.import:${type.id}`,
      `person.read:${type.id}`,
    ]));
  });
  afterAll(() => harness.app.close());

  const upload = (
    name: string,
    content: Buffer | string,
    by = browser,
  ): ReturnType<Browser['post']> =>
    by
      .post(IMPORTS)
      .field('typeId', type.id)
      .attach('file', Buffer.from(content), name);
  const finish = async (id: string): Promise<Record<string, unknown>> => {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      const { body } = await browser.get(`${IMPORTS}/${id}`).expect(200);
      if (['done', 'failed'].includes(body.status as string)) return body;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error('The import did not finish');
  };
  const photo = (): Promise<Buffer> =>
    sharp({ create: { width: 9, height: 9, channels: 3, background: '#00f' } })
      .png()
      .toBuffer();

  it('previews, then saves the good rows and explains the bad ones', async () => {
    await harness.prisma.person.create({
      data: { typeId: type.id, identifier: 'CS-09', fullName: 'Old' },
    });
    const csv = [
      'cms_no,Name,cnic,department_code,valid_till,Shoe size',
      'cs-01,Ada Lovelace,3520212345671,dci,31/12/2030,38',
      'cs-02,Alan Turing,12,DCI,,',
      'cs-03,Grace Hopper,,XYZ,,',
      'CS-01,Copy Cat,,DCI,,',
      'cs-09,Already There,,DCI,,',
      ',,,,,',
      'cs-04,Edsger Dijkstra,,DCI,2030-12-31,"38, wide"',
    ].join('\r\n');
    const preview = await upload('people.csv', csv).expect(201);
    expect(preview.body).toMatchObject({
      status: 'preview',
      counts: { ready: 2, invalid: 4, imported: 0, skipped: 0, photos: 0 },
      ignoredColumns: ['Shoe size'],
    });
    expect(await harness.prisma.person.count()).toBe(1);

    const id = preview.body.id as string;
    const bad = await browser.get(`${IMPORTS}/${id}/rows?state=invalid`);
    expect(
      (bad.body.items as { rowNumber: number; problems: string[] }[]).map(
        ({ rowNumber, problems }) => [rowNumber, problems[0]],
      ),
    ).toEqual([
      [3, 'National ID: Enter 13 digits, like 00000-0000000-0'],
      [4, 'Department: "XYZ" is not in the list'],
      [5, 'ID number CS-01 is also in row 2'],
      [6, 'A student with ID number CS-09 exists already'],
    ]);

    await browser.post(`${IMPORTS}/${id}/start`).expect(200);
    await browser.post(`${IMPORTS}/${id}/start`).expect(409);
    expect(await finish(id)).toMatchObject({
      status: 'done',
      counts: { ready: 0, imported: 2, invalid: 4 },
    });
    const ada = await harness.prisma.person.findFirstOrThrow({
      where: { identifier: 'CS-01' },
      include: { department: true },
    });
    expect(ada).toMatchObject({
      fullName: 'Ada Lovelace',
      nationalId: '35202-1234567-1',
      validTill: new Date('2030-12-31'),
      department: { code: 'DCI' },
    });

    const file = await browser
      .get(`${IMPORTS}/${id}/problems`)
      .responseType('blob')
      .expect(200);
    const rows = await readSheet(file.body as Buffer);
    expect(rows).toHaveLength(5);
    expect(rows[0].at(-1)).toBe('Problem');
  });

  it('reads an Excel file, including numbers typed as numbers', async () => {
    const data = await writeSpreadsheet(
      ['ID number', 'Full name', 'National ID'],
      [['77', 'Ada', '3520212345671']],
    );
    const preview = await upload('people.xlsx', data).expect(201);
    expect(preview.body.counts).toMatchObject({ ready: 1 });
  });

  it('adds photos from a ZIP, matched by file name', async () => {
    const image = await photo();
    const zip = makeZip({
      'data/people.csv': 'cms_no,name\ncs-01,Ada\ncs-02,Alan\ncs-03,Grace',
      'photos/CS-01.png': image,
      'cs-02.jpg': 'not an image',
      '../../../etc/cs-03.png': image,
      '__MACOSX/people.csv': 'junk',
      'photos/nobody.png': image,
    });
    const refused = await upload('people.zip', zip).expect(400);
    // yauzl refuses the whole archive because of the "../" path
    expect(refused.body.error.code).toBe('BAD_REQUEST');

    const safe = makeZip({
      'data/people.csv': 'cms_no,name\ncs-01,Ada\ncs-02,Alan\ncs-03,Grace',
      'photos/CS-01.png': image,
      'cs-02.jpg': 'not an image',
      '__MACOSX/people.csv': 'junk',
    });
    const preview = await upload('people.zip', safe).expect(201);
    expect(preview.body.counts).toMatchObject({ ready: 3, photos: 2 });

    const id = preview.body.id as string;
    await browser.post(`${IMPORTS}/${id}/start`).expect(200);
    expect(await finish(id)).toMatchObject({
      counts: { imported: 3, photos: 1 },
    });
    const people = await harness.prisma.person.findMany({
      orderBy: { identifier: 'asc' },
    });
    expect(people.map((person) => person.photoVersion !== null)).toEqual([
      true,
      false,
      false,
    ]);
    await browser.get(`/api/v1/people/${people[0].id}/photo`).expect(200);
  });

  it('skips someone who was added after the preview', async () => {
    const preview = await upload('a.csv', 'cms_no,name\n1,Ada\n2,Alan');
    await harness.prisma.person.create({
      data: { typeId: type.id, identifier: '1', fullName: 'Other' },
    });
    const id = preview.body.id as string;
    await browser.post(`${IMPORTS}/${id}/start`).expect(200);
    expect(await finish(id)).toMatchObject({
      counts: { imported: 1, skipped: 1 },
    });
  });

  it('handles a large file in several batches', async () => {
    const lines = Array.from({ length: 1234 }, (_, i) => `id-${i},Person`);
    const preview = await upload('a.csv', ['id,name', ...lines].join('\n'));
    const id = preview.body.id as string;
    await browser.post(`${IMPORTS}/${id}/start`).expect(200);
    expect(await finish(id)).toMatchObject({ counts: { imported: 1234 } });
  });

  it.each([
    ['a.csv', 'name\nAda', 'missing: ID number'],
    ['a.csv', 'cms_no,name', 'no rows'],
    ['a.csv', 'id,ID,name\n1,2,3', 'same name'],
    ['a.xlsx', 'not a spreadsheet', 'could not be read'],
    ['a.zip', 'not a zip', 'could not be read'],
    ['a.zip', makeZip({ 'a.png': 'x' }), 'no .xlsx or .csv'],
  ])('explains why %s (%p) cannot be used', async (name, content, reason) => {
    const response = await upload(name, content).expect(400);
    expect(response.body.error.message).toContain(reason);
  });

  it('offers a template that can be imported as it is', async () => {
    const response = await browser
      .get(`${IMPORTS}/template?typeId=${type.id}`)
      .responseType('blob')
      .expect(200);
    const [header] = await readSheet(response.body as Buffer);
    expect(header.slice(0, 3)).toEqual([
      'Full name',
      'ID number',
      'National ID',
    ]);
  });

  it('is closed to people who may not import this type', async () => {
    const other = await harness.createPersonType();
    const stranger = await harness.signInWith([`person.import:${other.id}`]);
    await upload('a.csv', 'id,name\n1,A', stranger.browser).expect(403);
    const { body } = await upload('a.csv', 'id,name\n1,A').expect(201);
    const path = `${IMPORTS}/${body.id}`;
    await stranger.browser.get(path).expect(403);
    await stranger.browser.get(`${path}/rows`).expect(403);
    await stranger.browser.get(`${path}/problems`).expect(403);
    await stranger.browser.post(`${path}/start`).expect(403);
    await stranger.browser.delete(path).expect(403);
  });
});
