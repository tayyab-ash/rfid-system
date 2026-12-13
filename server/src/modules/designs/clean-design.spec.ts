import { parseFragment } from 'parse5';
import { cleanDesign } from './clean-design';
import { elementsIn } from './html-tree';
import { renderDocument, renderPages } from './render-design';

const file = (name: string): { name: string; read: () => Promise<Buffer> } => ({
  name,
  read: () => Promise.resolve(Buffer.from(name)),
});

describe('cleanDesign', () => {
  it('removes everything that could run, load or navigate', async () => {
    const { html, css, warnings } = await cleanDesign(
      `<html><head>
        <script>steal()</script>
        <meta http-equiv="refresh" content="0;url=https://evil.example">
        <base href="https://evil.example/">
        <link rel="stylesheet" href="https://evil.example/a.css">
        <style>
          @import url("https://evil.example/b.css");
          p { color: red; background: url(https://evil.example/c.png) }
          b { background: url('file:///etc/passwd') }
        </style>
      </head><body onload="steal()">
        <p onclick="steal()" style="color:blue;background:url(//evil.example/d.png)">Hi</p>
        <a href="javascript:steal()">link</a>
        <img src="https://evil.example/e.png" srcset="https://evil.example/f.png 2x" onerror="steal()">
        <iframe src="file:///etc/passwd"></iframe>
        <object data="x"></object>
        <form action="https://evil.example"><input></form>
        <svg><script>steal()</script><rect fill="url(https://evil.example/g)"/></svg>
      </body></html>`,
      [],
    );
    const output = html + css;
    expect(output).not.toMatch(
      /evil|steal|script|iframe|passwd|javascript|on\w+=/i,
    );
    expect(output).toContain('Hi');
    expect(css).toContain('color: red');
    expect(html).toContain('color:blue');
    expect(warnings).toEqual(
      expect.arrayContaining([
        'Scripts were removed',
        '<iframe> was removed',
        expect.stringContaining('is on another website'),
      ]),
    );
  });

  it('cannot be ended early by its own styles', async () => {
    const { css } = await cleanDesign(
      '<style>p::after { content: "\\3c/style><script>x()" } i { content: "</st" "yle>" }</style><p>x</p>',
      [],
    );
    expect(css).not.toContain('</');
  });

  it('collects the files it uses, wherever the ZIP put them', async () => {
    const design = await cleanDesign(
      `<link rel="stylesheet" href="css/main.css">
       <style>@font-face { font-family: X; src: url("fonts/x.woff2") }</style>
       <img src="./images/Front%20Side.PNG"><img src="images/front side.png">
       <img src="missing.png">`,
      [
        {
          name: 'My card/css/main.css',
          read: (): Promise<Buffer> =>
            Promise.resolve(Buffer.from('p{background:url(../images/bg.jpg)}')),
        },
        file('My card/fonts/x.woff2'),
        file('My card/images/front side.png'),
        file('My card/images/bg.jpg'),
        file('My card/unused.png'),
      ],
    );
    expect(design.assets).toHaveLength(4);
    expect(design.css).toMatch(/url\(image-\d\.webp\)/);
    expect(design.css).toMatch(/url\(font-\d\.woff2\)/);
    expect(design.warnings).toEqual([
      'The file "missing.png" was not found or cannot be used',
    ]);
  });

  it('reads the size and keeps the styles of the body', async () => {
    const design = await cleanDesign(
      `<meta name="page-size" content="85.6mm 54mm"><meta name="design-width" content="1011">
       <style>body { color: red } body.dark p { color: white } .body { top: 0 } html, :root { left: 0 }</style>
       <body class="dark" style="font-size:20px"><p>Hi</p></body>`,
      [],
    );
    expect(design.size).toEqual({
      widthMm: 85.6,
      heightMm: 54,
      canvasWidth: 1011,
    });
    expect(design.html).toContain(
      '<section class="rfid-page dark" style="font-size:20px">',
    );
    expect(design.css).toContain('.rfid-page.dark p');
    expect(design.css).toContain('.body {');
    expect(design.css).toContain('.rfid-page, .rfid-page {');
  });

  it('makes a page of each marked element, or one of everything', async () => {
    const two = await cleanDesign(
      '<div data-page>Front</div><p>ignored</p><div data-page>Back</div>',
      [],
    );
    expect(two.html.match(/<section/g)).toHaveLength(2);
    expect(two.html).not.toContain('ignored');
    const one = await cleanDesign('<p>Only</p>', []);
    expect(one.html.match(/<section/g)).toHaveLength(1);
  });

  it('names unknown placeholders, and refuses an empty design', async () => {
    const { warnings } = await cleanDesign(
      '<p data-if="photos">{{fullName}} {{ custom.blood }} {{nmae}}</p>',
      [],
    );
    expect(warnings).toEqual([
      '{{nmae}} is not a known placeholder and stays empty',
      '{{photos}} is not a known placeholder and stays empty',
    ]);
    await expect(
      cleanDesign('<body> <script>x()</script> </body>', []),
    ).rejects.toThrow('nothing to print');
  });
});

describe('renderPages', () => {
  it('treats values as text, never as markup', () => {
    const [page] = renderPages(
      '<section><p title="{{address}}">{{fullName}}</p></section>',
      [{ fullName: '<script>x()</script>', address: '"><img src=x>' }],
    );
    const tags = elementsIn(parseFragment(page)).map(({ tagName }) => tagName);
    expect(tags).toEqual(['section', 'p']);
    expect(page).toContain('&lt;script&gt;');
  });

  it('follows data-if and data-unless, and drops empty images', () => {
    const html =
      '<section><img src="{{photo}}"><i data-unless="photo">none</i><b data-if="session">{{session}}</b></section>';
    const [withPhoto, without] = renderPages(html, [
      { photo: 'a.webp', session: '' },
      { photo: '', session: '2025' },
    ]);
    expect(withPhoto).toBe('<section><img src="a.webp"></section>');
    expect(without).toBe('<section><i>none</i><b>2025</b></section>');
  });

  it('puts the policy before anything from the design', () => {
    const document = renderDocument(
      { html: '', css: 'p{}', widthMm: 54, heightMm: 86, canvasWidth: 540 },
      ['<section></section>'],
      '#123456',
    );
    expect(document.indexOf("default-src 'none'")).toBeGreaterThan(0);
    expect(document.indexOf("default-src 'none'")).toBeLessThan(
      document.indexOf('p{}'),
    );
  });
});
