import { basename, extname } from 'node:path';
import { buffer } from 'node:stream/consumers';
import { promisify } from 'node:util';
import yauzl, { Entry, Options, ZipFile } from 'yauzl';
import { AppException } from '../../common/errors/app.exception';

const MB = 1024 * 1024;
const MAX_ENTRIES = 25_000;
const MAX_FILE_BYTES = 50 * MB;
const MAX_TOTAL_BYTES = 1024 * MB;

const PHOTO_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const SHEET_EXTENSIONS = new Set(['.xlsx', '.csv']);

// validateEntrySizes makes reading fail when a file is larger than it claims
const OPTIONS: Options = { lazyEntries: true, validateEntrySizes: true };
const fromBuffer = promisify<Buffer, Options, ZipFile>(yauzl.fromBuffer);
const fromPath = promisify<string, Options, ZipFile>(yauzl.open);

/**
 * Entry names are only used for matching, never as a path on disk, so a ZIP
 * cannot write outside its folder.
 */
export type Archive = {
  sheet: { name: string; read: () => Promise<Buffer> };
  /** Photos by upper-case file name without extension. */
  photos: Map<string, () => Promise<Buffer>>;
  close: () => void;
};

export async function openArchive(path: string): Promise<Archive> {
  const zip = await open(() =>
    fromPath(path, { ...OPTIONS, autoClose: false }),
  );
  try {
    const entries = (await listEntries(zip)).filter(isRealFile);
    const sheets = entries.filter((entry) =>
      SHEET_EXTENSIONS.has(extensionOf(entry)),
    );
    if (sheets.length !== 1) {
      throw new AppException(
        'BAD_REQUEST',
        sheets.length === 0
          ? 'The ZIP has no .xlsx or .csv file.'
          : 'The ZIP has more than one .xlsx or .csv file.',
      );
    }
    const read =
      (entry: Entry): (() => Promise<Buffer>) =>
      () =>
        readEntry(zip, entry);
    return {
      sheet: { name: sheets[0].fileName, read: read(sheets[0]) },
      photos: new Map(
        entries
          .filter((entry) => PHOTO_EXTENSIONS.has(extensionOf(entry)))
          .map((entry) => [
            basename(entry.fileName, extname(entry.fileName))
              .trim()
              .toUpperCase(),
            read(entry),
          ]),
      ),
      close: () => zip.close(),
    };
  } catch (error) {
    zip.close();
    throw error;
  }
}

/** An .xlsx is a ZIP too. Refuses one that would unpack to a huge size. */
export async function assertReasonableZip(data: Buffer): Promise<void> {
  await listEntries(await open(() => fromBuffer(data, OPTIONS)));
}

async function open(start: () => Promise<ZipFile>): Promise<ZipFile> {
  try {
    return await start();
  } catch {
    throw new AppException(
      'BAD_REQUEST',
      'This file could not be read. Use an .xlsx, .csv or .zip file.',
    );
  }
}

function listEntries(zip: ZipFile): Promise<Entry[]> {
  return new Promise((resolve, reject) => {
    const entries: Entry[] = [];
    let total = 0;
    const refuse = (message: string): void =>
      reject(new AppException('BAD_REQUEST', message));
    zip.on('entry', (entry: Entry) => {
      entries.push(entry);
      total += entry.uncompressedSize;
      if (
        entries.length > MAX_ENTRIES ||
        entry.uncompressedSize > MAX_FILE_BYTES ||
        total > MAX_TOTAL_BYTES
      ) {
        refuse('This file is too large once unpacked.');
        return;
      }
      zip.readEntry();
    });
    zip.on('end', () => resolve(entries));
    zip.on('error', () => refuse('This file is damaged.'));
    zip.readEntry();
  });
}

async function readEntry(zip: ZipFile, entry: Entry): Promise<Buffer> {
  const openStream = promisify(zip.openReadStream.bind(zip)) as (
    entry: Entry,
  ) => Promise<NodeJS.ReadableStream>;
  return buffer(await openStream(entry));
}

const extensionOf = (entry: Entry): string =>
  extname(entry.fileName).toLowerCase();

/** Skips folders and the hidden files macOS adds. */
const isRealFile = (entry: Entry): boolean =>
  !entry.fileName.endsWith('/') &&
  !entry.fileName.startsWith('__MACOSX/') &&
  !basename(entry.fileName).startsWith('.');
