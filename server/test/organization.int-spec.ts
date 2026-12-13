import sharp from 'sharp';
import { Browser, Harness } from './harness';

const BRANDING = '/api/v1/settings/branding';

describe('organization', () => {
  let harness: Harness;
  let browser: Browser;

  beforeAll(async () => {
    harness = await Harness.start();
  });
  beforeEach(async () => {
    await harness.reset();
    ({ browser } = await harness.signInWith([
      'settings.manage',
      'lookup.manage',
    ]));
  });
  afterAll(() => harness.app.close());

  describe('branding', () => {
    it('has defaults, is public, and is used in emails', async () => {
      const before = await harness.browser().get(BRANDING).expect(200);
      expect(before.body).toEqual({
        name: 'RFID System',
        color: '#0e6b5c',
        logoVersion: null,
      });

      await browser
        .put(BRANDING)
        .send({ name: 'Acme College', color: '#AA3300' })
        .expect(200);
      const after = await harness.browser().get(BRANDING);
      expect(after.body).toMatchObject({
        name: 'Acme College',
        color: '#aa3300',
      });
      await harness.signIn(await harness.createUser());
      expect(harness.sentMail.at(-1)?.subject).toContain('Acme College');
    });

    it('rejects a color that is not a hex code', () =>
      browser
        .put(BRANDING)
        .send({ name: 'Acme', color: 'red;}body{display:none' })
        .expect(400));

    it('re-encodes a logo, replaces it, and removes it', async () => {
      const png = await sharp({
        create: { width: 1200, height: 600, channels: 3, background: '#f00' },
      })
        .png()
        .toBuffer();
      const upload = (): ReturnType<Browser['put']> =>
        browser.put(`${BRANDING}/logo`).attach('file', png, '../../evil.svg');
      const first = await upload().expect(200);
      const second = await upload().expect(200);
      expect(first.body.logoVersion).not.toBe(second.body.logoVersion);

      const logo = await harness.browser().get(`${BRANDING}/logo`).expect(200);
      expect(logo.headers['content-type']).toBe('image/webp');
      const size = await sharp(logo.body as Buffer).metadata();
      expect([size.format, size.width, size.height]).toEqual([
        'webp',
        512,
        256,
      ]);

      await browser.delete(`${BRANDING}/logo`).expect(200);
      await harness.browser().get(`${BRANDING}/logo`).expect(404);
    });

    it.each([
      ['text named .png', Buffer.from('<?php echo 1;')],
      [
        'an SVG, which can carry scripts',
        Buffer.from(
          '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>',
        ),
      ],
    ])('rejects %s', async (_name, content) => {
      await browser
        .put(`${BRANDING}/logo`)
        .attach('file', content, 'logo.png')
        .expect(400);
    });

    it('rejects a file over 2 MB', async () => {
      const response = await browser
        .put(`${BRANDING}/logo`)
        .attach('file', Buffer.alloc(3 * 1024 * 1024), 'logo.png')
        .expect(413);
      expect(response.body.error.code).toBe('PAYLOAD_TOO_LARGE');
    });
  });

  describe('departments, programs and sessions', () => {
    it('links a program to a department and level, and protects those in use', async () => {
      const department = await browser
        .post('/api/v1/departments')
        .send({ name: ' Computing ', code: 'dci', isActive: true })
        .expect(201);
      expect(department.body).toMatchObject({ name: 'Computing', code: 'DCI' });

      const level = await browser
        .post('/api/v1/program-levels')
        .send({ name: 'Bachelor', isActive: true })
        .expect(201);

      const program = await browser
        .post('/api/v1/programs')
        .send({
          name: 'Computer Science',
          code: 'BSCS',
          levelId: level.body.id,
          departmentId: department.body.id,
          isActive: true,
        })
        .expect(201);
      expect(program.body).toMatchObject({
        departmentName: 'Computing',
        levelName: 'Bachelor',
      });

      const path = `/api/v1/departments/${department.body.id}`;
      const refused = await browser.delete(path).expect(409);
      expect(refused.body.error.message).toContain('Make it inactive');

      await browser
        .delete(`/api/v1/program-levels/${level.body.id}`)
        .expect(409);

      await browser.delete(`/api/v1/programs/${program.body.id}`).expect(204);
      await browser.delete(path).expect(204);
    });

    it('requires a level and a department from the lists', async () => {
      const response = await browser
        .post('/api/v1/programs')
        .send({ name: 'X', code: 'X', levelId: 'Bachelor', isActive: true })
        .expect(400);
      expect(response.body.error.fields).toEqual({
        levelId: ['Choose a level'],
        departmentId: ['Choose a department'],
      });
    });

    it('reports a duplicate code on its field', async () => {
      const body = { name: 'Computing', code: 'DCI', isActive: true };
      await browser.post('/api/v1/departments').send(body).expect(201);
      const response = await browser
        .post('/api/v1/departments')
        .send({ ...body, name: 'Other' })
        .expect(409);
      expect(response.body.error.fields).toHaveProperty('code');
    });

    it('lets any signed-in user read, search and filter', async () => {
      for (const [name, isActive] of [
        ['2025-2029', true],
        ['2020-2024', false],
      ] as const) {
        await browser
          .post('/api/v1/academic-sessions')
          .send({ name, isActive })
          .expect(201);
      }
      const reader = await harness.signInWith([]);
      const list = async (query: string): Promise<string[]> => {
        const response = await reader.browser
          .get(`/api/v1/academic-sessions?${query}`)
          .expect(200);
        return (response.body.items as { name: string }[]).map(
          ({ name }) => name,
        );
      };
      expect(await list('order=asc')).toEqual(['2020-2024', '2025-2029']);
      expect(await list('isActive=true')).toEqual(['2025-2029']);
      expect(await list('isActive=false')).toEqual(['2020-2024']);
      expect(await list('q=2025')).toEqual(['2025-2029']);
    });

    it('answers 404 when changing something that is gone', () =>
      browser
        .put('/api/v1/departments/00000000-0000-4000-8000-000000000000')
        .send({ name: 'X', code: 'X', isActive: true })
        .expect(404));
  });
});
