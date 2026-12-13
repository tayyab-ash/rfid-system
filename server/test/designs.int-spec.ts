import sharp from 'sharp';
import { PdfService } from '../src/common/pdf/pdf.service';
import {
  renderDocument,
  renderPages,
} from '../src/modules/designs/render-design';
import { isGotenbergUp } from './gotenberg';
import { Browser, Harness } from './harness';
import { makeZip } from './zip';

const DESIGNS = '/api/v1/designs';

describe('designs', () => {
  let harness: Harness;
  let browser: Browser;

  beforeAll(async () => {
    harness = await Harness.start();
  });
  beforeEach(async () => {
    await harness.reset();
    ({ browser } = await harness.signInWith(['design.manage']));
  });
  afterAll(() => harness.app.close());

  const upload = (
    content: Buffer | string,
    fileName = 'card.html',
    { name = 'My card', kind = 'CARD' } = {},
  ): ReturnType<Browser['post']> =>
    browser
      .post(DESIGNS)
      .field('name', name)
      .field('kind', kind)
      .attach('file', Buffer.from(content), fileName);
  const image = (): Promise<Buffer> =>
    sharp({ create: { width: 9, height: 9, channels: 3, background: '#00f' } })
      .png()
      .toBuffer();

  it('imports a ZIP, exports it, and imports the export unchanged', async () => {
    const zip = makeZip({
      'card/index.html':
        '<meta name="page-size" content="54mm 85.6mm"><body class="x"><div data-page><img src="img/a.png">{{fullName}}</div><div data-page>Back</div></body>',
      'card/img/a.png': await image(),
    });
    const created = await upload(zip, 'card.zip').expect(201);
    expect(created.body).toMatchObject({
      pageCount: 2,
      widthMm: 54,
      warnings: [],
      usedBy: [],
    });

    const path = `${DESIGNS}/${created.body.id}`;
    const exported = await browser
      .get(`${path}/file`)
      .responseType('blob')
      .expect(200);
    // Never shown by the browser on our own address
    expect(exported.headers['content-type']).toBe('application/octet-stream');
    expect(exported.headers['content-disposition']).toContain('My card.html');
    const html = (exported.body as Buffer).toString();
    expect(html).toContain('data:image/webp;base64,');

    const again = await upload(html, 'x.html', { name: 'Copy' }).expect(201);
    const [first, second] = await harness.prisma.design.findMany({
      orderBy: { createdAt: 'asc' },
    });
    expect(again.body.pageCount).toBe(2);
    expect(second.html).toBe(first.html);
    expect(second.css.trim()).toBe(first.css.trim());
  });

  it('previews with made-up details and nothing from outside', async () => {
    const { body } = await upload('<p>{{fullName}} {{bank.iban}}</p>');
    await browser.get(`${DESIGNS}/${body.id}/preview`).expect(200);
    expect(harness.printed[0].html).toContain('Ayesha Khan');
    expect(harness.printed[0].html).toContain("default-src 'none'");
  });

  it('replaces the file but keeps the name and size can be changed', async () => {
    const { body } = await upload('<p>Old</p>');
    const path = `${DESIGNS}/${body.id}`;
    const size = { widthMm: 85.6, heightMm: 54, canvasWidth: 1000 };
    await browser
      .put(path)
      .send({ name: 'Wide', ...size })
      .expect(200);
    const replaced = await browser
      .put(`${path}/file`)
      .attach('file', Buffer.from('<p>New</p>'), 'new.html')
      .expect(200);
    expect(replaced.body.name).toBe('Wide');
    await browser
      .put(path)
      .send({ name: 'Wide', ...size, widthMm: 5 })
      .expect(400);
  });

  it.each([
    ['card.pdf', 'x', 'Choose an .html or .zip'],
    ['card.html', '   ', 'nothing to print'],
    ['card.html', '<style>p{</style><p>x</p>', 'styles of this design'],
    ['card.zip', makeZip({ 'a.png': 'x' }), 'no .html'],
    ['card.zip', makeZip({ 'a.html': 'x', 'b.html': 'y' }), 'more than one'],
  ])('explains why %s cannot be used', async (name, content, reason) => {
    const response = await upload(content, name).expect(400);
    expect(response.body.error.message).toContain(reason);
  });

  it('protects a design that is in use', async () => {
    const { body } = await upload('<p>x</p>');
    const personType = await harness.createPersonType();
    const cardType = await harness.prisma.cardType.create({
      data: { name: 'ID', personTypeId: personType.id, designId: body.id },
    });
    const path = `${DESIGNS}/${body.id}`;
    await browser.delete(path).expect(409);
    await harness.prisma.cardType.delete({ where: { id: cardType.id } });
    await browser.delete(path).expect(204);
  });

  (isGotenbergUp ? describe : describe.skip)('with the real Gotenberg', () => {
    it('makes a PDF with exact card-sized pages, and a preview', async () => {
      const real = await Harness.start({ realPdf: true });
      try {
        const admin = await real.signInWith(['design.manage']);
        const { body } = await admin.browser
          .post(DESIGNS)
          .field('name', 'Real')
          .field('kind', 'CARD')
          .attach(
            'file',
            Buffer.from(
              '<style>body{background:#f00}</style><div data-page>A</div><div data-page>B</div>',
            ),
            'a.html',
          );
        const preview = await admin.browser
          .get(`${DESIGNS}/${body.id}/preview`)
          .expect(200);
        const { data, info } = await sharp(preview.body as Buffer)
          .removeAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true });
        expect([info.width, info.height]).toEqual([480 * 2 + 24, 761]);
        // The red background of the second page, near its right edge
        const pixel = (300 * info.width + info.width - 20) * info.channels;
        expect([...data.subarray(pixel, pixel + 3)]).toEqual([255, 0, 0]);
      } finally {
        await real.app.close();
      }
    });

    it('prints what is low on a canvas larger than the sheet', async () => {
      const design = {
        html: '<section class="rfid-page"><p>Low</p></section>',
        css: 'p { position: absolute; top: 900px; display: flex }',
        widthMm: 54,
        heightMm: 85.6,
        canvasWidth: 638,
      };
      const html = renderDocument(
        design,
        renderPages(design.html, [{}, {}]),
        '#000000',
      );
      const pdf = await new PdfService().toPdf(
        { html, files: new Map() },
        design,
      );
      const text = pdf.toString('latin1');
      expect(text.match(/\/Type\s*\/Page\b/g)).toHaveLength(2);
      // A PDF only contains a font when some text is visible
      expect(text).toContain('/BaseFont');
    });
  });
});
