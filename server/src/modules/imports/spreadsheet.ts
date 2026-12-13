import { parse } from 'csv-parse/sync';
import { readSheet } from 'read-excel-file/node';
import writeSheet from 'write-excel-file/node';
import { AppException } from '../../common/errors/app.exception';
import { assertReasonableZip } from '../../common/zip';
import type { RawValue } from '../people/person-rules';

export const MAX_ROWS = 20_000;
const MAX_COLUMNS = 100;

export type SheetRow = { rowNumber: number; cells: Record<string, RawValue> };
export type Sheet = { columns: string[]; rows: SheetRow[] };

/** Reads the first sheet of an .xlsx file, or a .csv file. */
export async function readSpreadsheet(
  fileName: string,
  data: Buffer,
): Promise<Sheet> {
  const table = fileName.toLowerCase().endsWith('.csv')
    ? readCsv(data)
    : await readExcel(data);
  const [header = [], ...body] = table;

  const columns = header.map((cell) => String(cell ?? '').trim());
  const named = columns.filter(Boolean);
  if (named.length === 0 || columns.length > MAX_COLUMNS) {
    throw unreadable('The first row must contain the column names.');
  }
  if (new Set(named.map((name) => name.toLowerCase())).size < named.length) {
    throw unreadable('Two columns have the same name.');
  }

  const rows = body
    .map((cells, index) => ({
      rowNumber: index + 2,
      cells: Object.fromEntries(
        columns.flatMap((name, column) =>
          name ? [[name, cells[column] ?? null] as const] : [],
        ),
      ),
    }))
    .filter(({ cells }) =>
      Object.values(cells).some((cell) => String(cell ?? '').trim() !== ''),
    );
  if (rows.length === 0) throw unreadable('The file has no rows.');
  if (rows.length > MAX_ROWS) {
    throw unreadable(
      `The file has more than ${MAX_ROWS.toLocaleString('en')} rows. Split it into smaller files.`,
    );
  }
  return { columns: named, rows };
}

/** Builds an .xlsx file with a bold header row. */
export async function writeSpreadsheet(
  columns: string[],
  rows: string[][],
): Promise<Buffer> {
  const header = columns.map((value) => ({
    value,
    fontWeight: 'bold' as const,
  }));
  // Typed as text, so a cell starting with "=" can never run as a formula
  const body = rows.map((row) => row.map((value) => ({ value, type: String })));
  return writeSheet([header, ...body], {
    columns: columns.map((name) => ({ width: Math.max(16, name.length + 4) })),
    stickyRowsCount: 1,
  }).toBuffer();
}

function readCsv(data: Buffer): RawValue[][] {
  try {
    return parse(data, {
      bom: true,
      relax_column_count: true,
      skip_empty_lines: false,
      to: MAX_ROWS + 2,
    });
  } catch {
    throw unreadable('This CSV file is damaged.');
  }
}

async function readExcel(data: Buffer): Promise<RawValue[][]> {
  await assertReasonableZip(data);
  try {
    return await readSheet(data);
  } catch {
    throw unreadable(
      'This file could not be read. Save it as .xlsx or .csv and try again.',
    );
  }
}

const unreadable = (message: string): AppException =>
  new AppException('BAD_REQUEST', message);
