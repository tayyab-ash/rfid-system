import { randomUUID } from 'node:crypto';
import { extname } from 'node:path';
import type { Prisma } from '../../../generated/prisma/client';
import { AppException } from '../../common/errors/app.exception';
import { toPrintImage } from '../../common/storage/images';
import type { StorageService } from '../../common/storage/storage.service';
import { openZip } from '../../common/zip';
import { cleanDesign, DesignFile, DesignSize } from './clean-design';
import type { DesignKindName } from './dto/design.dto';

/** ID-1 cards, the size of a bank card, upright; and A4 on its side. */
const DEFAULT_SIZE: Record<DesignKindName, DesignSize> = {
  CARD: { widthMm: 54, heightMm: 85.6, canvasWidth: 638 },
  VOUCHER: { widthMm: 297, heightMm: 210, canvasWidth: 1123 },
};
const HTML_EXTENSIONS = new Set(['.html', '.htm']);

export const designFolder = (version: string): string => `designs/${version}`;

export type ImportedDesign = Pick<
  Prisma.DesignUncheckedCreateInput,
  | 'html'
  | 'css'
  | 'widthMm'
  | 'heightMm'
  | 'canvasWidth'
  | 'version'
  | 'assets'
  | 'warnings'
>;

/**
 * Cleans a design and stores its images and fonts. Returns the columns to
 * save. Also used by the seed, so it does not depend on Nest.
 */
export async function importDesign(
  storage: StorageService,
  kind: DesignKindName,
  source: string,
  files: DesignFile[] = [],
): Promise<ImportedDesign> {
  const design = await cleanDesign(source, files);
  const version = randomUUID();
  const { warnings } = design;
  try {
    for (const { name, read } of design.assets) {
      const original = await read();
      const isFont = name.startsWith('font-');
      const data = isFont ? original : await toPrintImage(original);
      if (data) await storage.write(`${designFolder(version)}/${name}`, data);
      else warnings.push('An image is damaged and will not be printed');
    }
  } catch (error) {
    await storage.removeFolder(designFolder(version));
    throw error;
  }
  return {
    html: design.html,
    css: design.css,
    ...DEFAULT_SIZE[kind],
    ...design.size,
    version,
    assets: design.assets.map(({ name }) => name),
    warnings,
  };
}

/** Opens an uploaded .html file, or a .zip with one .html file and its images. */
export async function readDesignUpload(
  fileName: string,
  data: Buffer,
): Promise<{ source: string; files: DesignFile[]; close: () => void }> {
  const extension = extname(fileName).toLowerCase();
  if (HTML_EXTENSIONS.has(extension)) {
    return { source: data.toString('utf8'), files: [], close: (): void => {} };
  }
  if (extension !== '.zip') {
    throw new AppException('BAD_REQUEST', 'Choose an .html or .zip file.');
  }
  const { files, close } = await openZip(data);
  const pages = files.filter(({ name }) =>
    HTML_EXTENSIONS.has(extname(name).toLowerCase()),
  );
  if (pages.length !== 1) {
    close();
    throw new AppException(
      'BAD_REQUEST',
      pages.length === 0
        ? 'The ZIP has no .html file.'
        : 'The ZIP has more than one .html file. Put both sides of a card in one file, each in an element with data-page.',
    );
  }
  return { source: (await pages[0].read()).toString('utf8'), files, close };
}
