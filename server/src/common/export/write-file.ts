import writeSheet from 'write-excel-file/node';

export type Cell = string | number | null;

/** Builds an .xlsx file with a bold header row. */
export async function writeSpreadsheet(
  columns: string[],
  rows: Cell[][],
): Promise<Buffer> {
  const header = columns.map((value) => ({
    value,
    fontWeight: 'bold' as const,
  }));
  // Text is typed as text, so a cell starting with "=" never runs as a formula
  const body = rows.map((row) =>
    row.map((value) =>
      typeof value === 'number'
        ? { value, type: Number }
        : { value: value ?? '', type: String },
    ),
  );
  return writeSheet([header, ...body], {
    columns: columns.map((name) => ({ width: Math.max(16, name.length + 4) })),
    stickyRowsCount: 1,
  }).toBuffer();
}

/** Builds a .csv file that Excel opens with the right letters. */
export function writeCsv(columns: string[], rows: Cell[][]): Buffer {
  const lines = [columns, ...rows].map((row) => row.map(toCsvCell).join(','));
  return Buffer.from(`﻿${lines.join('\r\n')}\r\n`);
}

/** A phone number or an amount, which is harmless although it may start with + or -. */
const PLAIN_NUMBER = /^[+-]?[\d\s().-]+$/;

function toCsvCell(value: Cell): string {
  if (value === null) return '';
  let text = String(value);
  // Excel runs such text as a formula, which could leak data from the file.
  // An apostrophe in front makes it plain text.
  if (/^[=+\-@\t\r]/.test(text) && !PLAIN_NUMBER.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}
