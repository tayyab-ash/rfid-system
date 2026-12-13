import { defaultTreeAdapter, parseFragment, serializeOuter } from 'parse5';
import type { DesignSize } from './clean-design';
import { attributeOf, isElement, ParentNode } from './html-tree';
import { fillText, Values } from './placeholders';

export type PrintableDesign = DesignSize & { html: string; css: string };

/**
 * Nothing may run and nothing may be fetched except the images and fonts sent
 * along. It comes first in the document, so a design cannot get before it.
 */
const POLICY =
  "default-src 'none'; img-src file: data:; font-src file: data:; style-src 'unsafe-inline'";

const PX_PER_MM = 96 / 25.4;

/**
 * Fills the design in, once for each set of values, and returns the pages.
 * Values become text nodes and attributes of a parsed tree, so whatever a
 * name contains, it can never turn into markup.
 */
export function renderPages(html: string, people: Values[]): string[] {
  return people.flatMap((values) => {
    // Parsed again each time: filling in changes the tree
    const fragment = parseFragment(html);
    fillNode(fragment, values);
    return fragment.childNodes
      .filter(isElement)
      .map((section) => serializeOuter(section));
  });
}

/** A document with one sheet of paper for each page. */
export function renderDocument(
  design: PrintableDesign,
  pages: string[],
  brandColor: string,
): string {
  const { widthMm, heightMm, canvasWidth } = design;
  const scale = (widthMm * PX_PER_MM) / canvasWidth;
  return wrap(
    design,
    pages,
    brandColor,
    `@page { size: ${widthMm}mm ${heightMm}mm; margin: 0 }
    .rfid-sheet { width: ${widthMm}mm; height: ${heightMm}mm; break-after: page }
    .rfid-sheet:last-child { break-after: auto }`,
    scale,
  );
}

const PREVIEW_GAP = 24;

/** The pages side by side, and the size of that picture. */
export function renderPreview(
  design: PrintableDesign,
  pages: string[],
  brandColor: string,
  pageWidth: number,
): { html: string; width: number; height: number } {
  const pageHeight = Math.round((pageWidth * design.heightMm) / design.widthMm);
  const html = wrap(
    design,
    pages,
    brandColor,
    `body { display: flex; gap: ${PREVIEW_GAP}px }
    .rfid-sheet { width: ${pageWidth}px; height: ${pageHeight}px; flex: none }`,
    pageWidth / design.canvasWidth,
  );
  return {
    html,
    width: pages.length * (pageWidth + PREVIEW_GAP) - PREVIEW_GAP,
    height: pageHeight,
  };
}

function wrap(
  { css, widthMm, heightMm, canvasWidth }: PrintableDesign,
  pages: string[],
  brandColor: string,
  pageCss: string,
  scale: number,
): string {
  const canvasHeight = (canvasWidth * heightMm) / widthMm;
  // !important keeps a design from moving or resizing the sheet it is on.
  // "contain: size" makes a sheet unbreakable: Chrome divides content over the
  // sheets before it scales, so it would cut off a canvas larger than its sheet.
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${POLICY}">
<style>
    html, body { margin: 0; padding: 0 }
    .rfid-page { --brand: ${brandColor}; font-family: sans-serif; background: #fff }
    ${css}
    ${pageCss}
    .rfid-sheet { position: relative !important; contain: size !important; overflow: hidden !important }
    .rfid-page { position: absolute !important; top: 0 !important; left: 0 !important;
      box-sizing: border-box !important; margin: 0 !important; overflow: hidden !important;
      width: ${canvasWidth}px !important; height: ${canvasHeight}px !important;
      transform: scale(${scale}) !important; transform-origin: 0 0 !important;
      print-color-adjust: exact }
</style>
</head>
<body>
${pages.map((page) => `<div class="rfid-sheet">${page}</div>`).join('\n')}
</body>
</html>`;
}

function fillNode(parent: ParentNode, values: Values): void {
  for (const node of [...parent.childNodes]) {
    if (defaultTreeAdapter.isTextNode(node)) {
      node.value = fillText(node.value, values);
      continue;
    }
    if (!isElement(node)) continue;

    const condition = attributeOf(node, 'data-if');
    const exception = attributeOf(node, 'data-unless');
    const isHidden =
      (condition !== undefined && !values[condition]) ||
      (exception !== undefined && !!values[exception]);
    node.attrs = node.attrs
      .filter(({ name }) => name !== 'data-if' && name !== 'data-unless')
      .map(({ value, ...attribute }) => ({
        ...attribute,
        value: fillText(value, values),
      }));
    // An image without a source would print as a broken picture
    const isEmptyImage =
      node.tagName === 'img' && !attributeOf(node, 'src')?.trim();
    if (isHidden || isEmptyImage) defaultTreeAdapter.detachNode(node);
    else fillNode(node, values);
  }
}
