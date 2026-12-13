import { basename } from 'node:path';
import { buffer } from 'node:stream/consumers';
import { promisify } from 'node:util';
import yauzl, { Entry, Options, ZipFile } from 'yauzl';
import { AppException } from './errors/app.exception';

const MB = 1024 * 1024;
const MAX_ENTRIES = 25_000;
const MAX_FILE_BYTES = 50 * MB;
const MAX_TOTAL_BYTES = 1024 * MB;
/** A spreadsheet is unpacked in memory, all at once. */
const MAX_SPREADSHEET_BYTES = 100 * MB;

// validateEntrySizes makes reading fail when a file is larger than it claims
const OPTIONS: Options = { lazyEntries: true, validateEntrySizes: true };
const fromBuffer = promisify<Buffer, Options, ZipFile>(yauzl.fromBuffer);
const fromPath = promisify<string, Options, ZipFile>(yauzl.open);

/**
 * The files in a ZIP. Names are only for matching, never used as a path on
 * disk, so a ZIP cannot write outside its folder.
 */
export type ZipArchive = {
  files: { name: string; read: () => Promise<Buffer> }[];
  close: () => void;
};

export async function openZip(source: string | Buffer): Promise<ZipArchive> {
  const options = { ...OPTIONS, autoClose: false };
  const zip = await open(() =>
    typeof source === 'string'
      ? fromPath(source, options)
      : fromBuffer(source, options),
  );
  try {
    const entries = (await listEntries(zip)).filter(isRealFile);
    return {
      files: entries.map((entry) => ({
        name: entry.fileName,
        read: () => readEntry(zip, entry),
      })),
      close: () => zip.close(),
    };
  } catch (error) {
    zip.close();
    throw error;
  }
}

/** An .xlsx is a ZIP too. Refuses one that would unpack to a huge size. */
export async function assertReasonableZip(data: Buffer): Promise<void> {
  await listEntries(
    await open(() => fromBuffer(data, OPTIONS)),
    MAX_SPREADSHEET_BYTES,
  );
}

async function open(start: () => Promise<ZipFile>): Promise<ZipFile> {
  try {
    return await start();
  } catch {
    throw new AppException(
      'BAD_REQUEST',
      'This file could not be read. It may be damaged or of another type.',
    );
  }
}

function listEntries(
  zip: ZipFile,
  maxTotal = MAX_TOTAL_BYTES,
): Promise<Entry[]> {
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
        total > maxTotal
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

/** Skips folders and the hidden files macOS adds. */
const isRealFile = (entry: Entry): boolean =>
  !entry.fileName.endsWith('/') &&
  !entry.fileName.startsWith('__MACOSX/') &&
  !basename(entry.fileName).startsWith('.');
