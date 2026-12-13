/** Files a design can be imported from, for file pickers. */
export const DESIGN_FILES = '.html,.htm,.zip';

/** Typed or pasted HTML is sent to the API as if it were a file. */
export const toHtmlFile = (html: string): File => new File([html], 'design.html', { type: 'text/html' });

/** A small two-sided card to start from. */
export const EXAMPLE_HTML = `<meta name="page-size" content="54mm 85.6mm">
<meta name="design-width" content="540">
<style>
  body { font-family: 'Noto Sans', sans-serif; text-align: center; }
  .top { background: var(--brand); color: white; padding: 40px 20px; font-size: 28px; }
  .photo { width: 240px; height: 240px; margin-top: 40px; object-fit: cover; border-radius: 16px; }
  h1 { font-size: 36px; }
  p { font-size: 22px; }
</style>

<div data-page>
  <div class="top">{{brand.name}}</div>
  <img class="photo" src="{{photo}}">
  <h1>{{fullName}}</h1>
  <p>{{identifier}}</p>
  <p data-if="department">{{department}}</p>
</div>

<div data-page>
  <div class="top">{{card.type}}</div>
  <p>If you find this card, please return it to {{brand.name}}.</p>
  <p>{{card.number}}</p>
</div>
`;

const EMBEDDED_FILE = /data:[\w/+.-]+;base64,[A-Za-z0-9+/=]+/g;
const SHORT_NAME = /saved-file-(\d+)/g;

/**
 * Images and fonts inside a design are very long texts, which make it unreadable
 * in an editor. This puts short names in their place until it is saved.
 */
export function shortenFiles(html: string): { html: string; files: string[] } {
  const files: string[] = [];
  const short = html.replace(EMBEDDED_FILE, (file) => {
    if (!files.includes(file)) files.push(file);
    return `saved-file-${files.indexOf(file) + 1}`;
  });
  return { html: short, files };
}

export const restoreFiles = (html: string, files: string[]): string =>
  html.replace(SHORT_NAME, (name, number: string) => files[Number(number) - 1] ?? name);
