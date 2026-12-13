import { writeCsv } from './write-file';

const linesOf = (file: Buffer): string[] =>
  file.toString('utf8').replace('﻿', '').split('\r\n');

describe('writeCsv', () => {
  it('quotes what would break the columns', () => {
    const file = writeCsv(['Name', 'Note'], [['Khan, Ada', 'said "hi"\nbye']]);
    expect(file.toString('utf8')).toBe(
      '﻿Name,Note\r\n"Khan, Ada","said ""hi""\nbye"\r\n',
    );
  });

  it.each([
    ['=HYPERLINK("http://x")', `"'=HYPERLINK(""http://x"")"`],
    ['@SUM(A1)', "'@SUM(A1)"],
    ['+cmd|x', "'+cmd|x"],
    ['+92 300 1234567', '+92 300 1234567'],
    ['-5', '-5'],
    [500.5, '500.5'],
    [null, ''],
  ])('writes %p safely', (value, expected) => {
    expect(linesOf(writeCsv(['A'], [[value]]))[1]).toBe(expected);
  });
});
