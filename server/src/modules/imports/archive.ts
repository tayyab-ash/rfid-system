import { basename, extname } from 'node:path';
import { AppException } from '../../common/errors/app.exception';
import { openZip } from '../../common/zip';

const PHOTO_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const SHEET_EXTENSIONS = new Set(['.xlsx', '.csv']);

/** A ZIP with one spreadsheet and, optionally, photos. */
export type Archive = {
  sheet: { name: string; read: () => Promise<Buffer> };
  /** Photos by upper-case file name without extension. */
  photos: Map<string, () => Promise<Buffer>>;
  close: () => void;
};

export async function openArchive(path: string): Promise<Archive> {
  const { files, close } = await openZip(path);
  const ofType = (extensions: Set<string>): typeof files =>
    files.filter(({ name }) => extensions.has(extname(name).toLowerCase()));

  const sheets = ofType(SHEET_EXTENSIONS);
  if (sheets.length !== 1) {
    close();
    throw new AppException(
      'BAD_REQUEST',
      sheets.length === 0
        ? 'The ZIP has no .xlsx or .csv file.'
        : 'The ZIP has more than one .xlsx or .csv file.',
    );
  }
  return {
    sheet: sheets[0],
    photos: new Map(
      ofType(PHOTO_EXTENSIONS).map(({ name, read }) => [
        basename(name, extname(name)).trim().toUpperCase(),
        read,
      ]),
    ),
    close,
  };
}
