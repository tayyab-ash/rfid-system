import {
  defaultTreeAdapter,
  html as htmlSpec,
  parse,
  serializeOuter,
} from 'parse5';
import { extname, posix } from 'node:path';
import postcss from 'postcss';
import { AppException } from '../../common/errors/app.exception';
import {
  attributeOf,
  ChildNode,
  Element,
  elementsIn,
  isElement,
  ParentNode,
  textIn,
} from './html-tree';
import { placeholdersIn } from './placeholders';

/** A file that came with the design, by its path in the ZIP. */
export type DesignFile = { name: string; read: () => Promise<Buffer> };

export type DesignSize = {
  widthMm: number;
  heightMm: number;
  canvasWidth: number;
};

export type CleanDesign = {
  /** One <section class="rfid-page"> for each page */
  html: string;
  css: string;
  /** From the design's own <meta> tags, where present */
  size: Partial<DesignSize>;
  /** Files the design uses, under the new names used in html and css */
  assets: { name: string; read: () => Promise<Buffer> }[];
  warnings: string[];
};

/** Marks the element that takes the place of <body> on each page. */
const PAGE_CLASS = 'rfid-page';

const TAGS = new Set(
  (
    'a abbr address article aside b blockquote br caption center code col ' +
    'colgroup dd div dl dt em figcaption figure font footer h1 h2 h3 h4 h5 h6 ' +
    'header hr i img label li main nav ol p pre q s section small span strong ' +
    'sub sup table tbody td tfoot th thead time tr u ul ' +
    'svg g path rect circle ellipse line polyline polygon text tspan defs ' +
    'linearGradient radialGradient stop clipPath mask use pattern symbol'
  ).split(' '),
);
/** Handled separately or without effect, so not worth a warning. */
const SILENTLY_DROPPED = new Set(['style', 'link', 'meta', 'title', 'base']);
const DROPPED_ATTRIBUTES = new Set([
  'srcset',
  'srcdoc',
  'background',
  'action',
  'formaction',
  'ping',
  'http-equiv',
  'data-page',
]);
const FONT_EXTENSIONS = new Set(['.woff2', '.woff', '.ttf', '.otf']);
const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.svg']);
/** Images that are filled in for each card. */
const IMAGE_PLACEHOLDER = /^\{\{\s*(photo|brand\.logo)\s*\}\}$/;

/**
 * Makes an uploaded design safe and self-contained. Scripts, outside links and
 * unknown elements are removed, and files are renamed to names we choose.
 *
 * This keeps designs tidy and tells the author what will not work. The actual
 * protection when printing is the Content-Security-Policy in renderDocument().
 */
export async function cleanDesign(
  source: string,
  files: DesignFile[],
): Promise<CleanDesign> {
  const cleaner = new Cleaner(files);
  const document = parse(source);
  const elements = elementsIn(document);

  const styles: string[] = [];
  for (const element of elements) {
    if (element.tagName === 'style') styles.push(textIn(element));
    const isStylesheet =
      element.tagName === 'link' &&
      attributeOf(element, 'rel')?.toLowerCase() === 'stylesheet';
    if (isStylesheet) {
      const href = attributeOf(element, 'href') ?? '';
      const file = cleaner.findFile(href);
      if (file) styles.push((await file.read()).toString('utf8'));
      else cleaner.warn(`The stylesheet "${short(href)}" was left out`);
    }
  }

  const body = elements.find(({ tagName }) => tagName === 'body')!;
  const marked = elementsIn(body).filter(
    (element) => attributeOf(element, 'data-page') !== undefined,
  );
  const sections =
    marked.length > 0
      ? marked.map((page) =>
          // Exported by us: it already stands for the body
          classesOf(page).includes(PAGE_CLASS)
            ? cleaner.makePage(page, page.childNodes)
            : cleaner.makePage(body, [page]),
        )
      : // Without page marks, the whole body is one page
        [cleaner.makePage(body, body.childNodes)];
  if (sections.every(isBlank)) {
    throw new AppException('BAD_REQUEST', 'This design has nothing to print.');
  }
  const html = sections.map((section) => serializeOuter(section)).join('');
  const css = cleaner.cleanCss(styles.join('\n'));

  for (const name of placeholdersIn(html).unknown) {
    cleaner.warn(`{{${name}}} is not a known placeholder and stays empty`);
  }
  return {
    html,
    css,
    size: readSize(elements),
    assets: [...cleaner.assets.values()],
    warnings: [...cleaner.warnings],
  };
}

class Cleaner {
  readonly warnings = new Set<string>();
  readonly assets = new Map<
    string,
    { name: string; read: () => Promise<Buffer> }
  >();

  constructor(private readonly files: DesignFile[]) {}

  warn(message: string): void {
    this.warnings.add(message);
  }

  /** Finds "images/logo.png" whatever folder the ZIP put it in. */
  findFile(reference: string): DesignFile | undefined {
    const path = normalizePath(reference);
    if (!path) return undefined;
    return (
      this.files.find(({ name }) => normalizePath(name) === path) ??
      this.files.find(({ name }) => normalizePath(name)?.endsWith(`/${path}`))
    );
  }

  /** A page takes the place of <body>, with its classes and styles. */
  makePage(body: Element, content: ChildNode[]): Element {
    const classes = new Set([PAGE_CLASS, ...classesOf(body)]);
    const style = this.cleanAttribute(
      'body',
      'style',
      attributeOf(body, 'style') ?? '',
    );
    const section = defaultTreeAdapter.createElement(
      'section',
      htmlSpec.NS.HTML,
      [
        { name: 'class', value: [...classes].join(' ') },
        ...(style ? [{ name: 'style', value: style }] : []),
      ],
    );
    this.copyChildren(content, section);
    return section;
  }

  private copyChildren(from: ChildNode[], to: ParentNode): void {
    for (const node of from) {
      if (defaultTreeAdapter.isTextNode(node)) {
        defaultTreeAdapter.insertText(to, node.value);
      } else if (isElement(node)) {
        const copy = this.copyElement(node);
        if (copy) defaultTreeAdapter.appendChild(to, copy);
      }
    }
  }

  cleanCss(css: string): string {
    let root: postcss.Root;
    try {
      root = postcss.parse(css);
    } catch {
      throw new AppException(
        'BAD_REQUEST',
        'The styles of this design contain a mistake.',
      );
    }
    root.walkAtRules(/^(import|charset|page|namespace)$/i, (rule) => {
      if (rule.name.toLowerCase() === 'import') {
        this.warn(`The stylesheet ${short(rule.params)} was left out`);
      }
      rule.remove();
    });
    root.walkComments((comment) => void comment.remove());
    root.walkRules((rule) => {
      // The design does not own the whole document, only its page
      rule.selector = rule.selector.replace(
        /(^|[\s,>+~(])(?:html|body|:root)(?![\w-])/gi,
        '$1.rfid-page',
      );
    });
    this.cleanDeclarations(root);
    // Text cannot end the <style> element it is placed in
    return root.toString().replace(/<(?=[/!])/g, '\\3c ');
  }

  private copyElement(element: Element): Element | null {
    const tag = element.tagName;
    if (!TAGS.has(tag)) {
      if (!SILENTLY_DROPPED.has(tag)) this.warn(`<${tag}> was removed`);
      return null;
    }
    const copy = defaultTreeAdapter.createElement(
      tag,
      element.namespaceURI,
      element.attrs.flatMap((attribute) => {
        const value = this.cleanAttribute(tag, attribute.name, attribute.value);
        return value === null ? [] : [{ ...attribute, value }];
      }),
    );
    this.copyChildren(element.childNodes, copy);
    return copy;
  }

  private cleanAttribute(
    tag: string,
    name: string,
    value: string,
  ): string | null {
    if (name.startsWith('on')) {
      this.warn('Scripts were removed');
      return null;
    }
    if (DROPPED_ATTRIBUTES.has(name)) return null;
    if (name === 'href') return value.startsWith('#') ? value : null;
    if (name === 'src') {
      return tag === 'img' ? this.imageSource(value) : null;
    }
    if (name === 'style') {
      try {
        const rule = postcss.parse(`a{${value}}`);
        this.cleanDeclarations(rule);
        const [first] = rule.nodes;
        return first.type === 'rule' ? first.nodes.map(String).join(';') : null;
      } catch {
        return null;
      }
    }
    // Such as fill="url(#gradient)", which only points inside the page
    return /url\(\s*['"]?(?!#)/i.test(value) ? null : value;
  }

  private cleanDeclarations(root: postcss.Root): void {
    root.walkDecls((declaration) => {
      let isUsable = true;
      const value = declaration.value.replace(
        /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\s*\)/gi,
        (_match, double?: string, single?: string, bare?: string) => {
          const reference = (double ?? single ?? bare ?? '').trim();
          if (reference.startsWith('#')) return `url(${reference})`;
          const name = this.assetFor(reference);
          if (!name) isUsable = false;
          return `url(${name})`;
        },
      );
      if (isUsable) declaration.value = value;
      else declaration.remove();
    });
  }

  private imageSource(value: string): string | null {
    const text = value.trim();
    return IMAGE_PLACEHOLDER.test(text) ? text : this.assetFor(text);
  }

  /** The new name for a file the design refers to, or null to leave it out. */
  private assetFor(reference: string): string | null {
    const known = this.assets.get(reference);
    if (known) return known.name;

    const embedded = /^data:([\w/+.-]+);base64,([\s\S]+)$/i.exec(reference);
    const file = embedded ? undefined : this.findFile(reference);
    const extension = embedded
      ? extensionOfMime(embedded[1])
      : extname(file?.name ?? '').toLowerCase();
    const isFont = FONT_EXTENSIONS.has(extension);
    if ((!embedded && !file) || !(isFont || IMAGE_EXTENSIONS.has(extension))) {
      this.warn(
        /^(https?:)?\/\//i.test(reference)
          ? `"${short(reference)}" is on another website and was left out. Put the file in the ZIP instead`
          : `The file "${short(reference)}" was not found or cannot be used`,
      );
      return null;
    }
    const number = this.assets.size + 1;
    const asset = {
      name: isFont ? `font-${number}${extension}` : `image-${number}.webp`,
      read: file
        ? file.read
        : (): Promise<Buffer> =>
            Promise.resolve(Buffer.from(embedded![2], 'base64')),
    };
    this.assets.set(reference, asset);
    return asset.name;
  }
}

const classesOf = (element: Element): string[] =>
  (attributeOf(element, 'class') ?? '').split(/\s+/).filter(Boolean);

const isBlank = (section: Element): boolean =>
  !section.childNodes.some(isElement) && textIn(section).trim() === '';

/**
 * The size can be set in the design itself:
 * <meta name="page-size" content="54mm 85.6mm">
 * <meta name="design-width" content="638">
 */
function readSize(elements: Element[]): Partial<DesignSize> {
  const meta = (name: string): string =>
    attributeOf(
      elements.find(
        (element) =>
          element.tagName === 'meta' && attributeOf(element, 'name') === name,
      ) ?? ({ attrs: [] } as unknown as Element),
      'content',
    ) ?? '';
  const page = /^\s*([\d.]+)\s*mm\s+([\d.]+)\s*mm\s*$/.exec(meta('page-size'));
  const width = Number.parseInt(meta('design-width'), 10);
  return {
    ...(page && { widthMm: Number(page[1]), heightMm: Number(page[2]) }),
    ...(width > 0 && { canvasWidth: width }),
  };
}

/** Null for anything that is not a plain path, such as a web address. */
function normalizePath(path: string): string | null {
  const plain = path.split(/[?#]/)[0].trim().replaceAll('\\', '/');
  if (!plain || /^[a-z][a-z\d+.-]*:|^\/\//i.test(plain)) return null;
  try {
    return posix
      .normalize(decodeURIComponent(plain))
      .replace(/^(\.{0,2}\/)+/, '')
      .toLowerCase();
  } catch {
    return null;
  }
}

const extensionOfMime = (mime: string): string =>
  ({
    'image/png': '.png',
    'image/jpeg': '.jpg',
    'image/webp': '.webp',
    'image/svg+xml': '.svg',
    'font/woff2': '.woff2',
    'font/woff': '.woff',
    'font/ttf': '.ttf',
    'font/otf': '.otf',
  })[mime.toLowerCase()] ?? '';

const short = (text: string): string =>
  text.length > 60 ? `${text.slice(0, 57)}…` : text;
