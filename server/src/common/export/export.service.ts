import {
  Injectable,
  Param,
  ParseEnumPipe,
  StreamableFile,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { today } from '../dates';
import { AppException } from '../errors/app.exception';
import type { Page, PageQueryDto } from '../pagination';
import { Cell, writeCsv, writeSpreadsheet } from './write-file';

const FORMATS = { csv: 'csv', xlsx: 'xlsx' } as const;
export type ExportFormat = keyof typeof FORMATS;

const MIME_TYPES: Record<ExportFormat, string> = {
  csv: 'text/csv; charset=utf-8',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};
const MAX_ROWS = 50_000;
const BATCH_SIZE = 5000;
const PAGING = new Set(['page', 'pageSize']);

/** The last part of a route such as "cards/export/:format". */
export const Format = (): ParameterDecorator =>
  Param('format', new ParseEnumPipe(FORMATS));

export type Column<Row> = { title: string; value: (row: Row) => Cell };

type ExportBase<Row> = {
  /** Start of the file name, such as "cards". */
  name: string;
  format: ExportFormat;
  columns: Column<Row>[];
};

/** Turns lists into files, and records who took which data. */
@Injectable()
export class ExportService {
  constructor(private readonly audit: AuditService) {}

  /**
   * All pages of a list. Uses the list as it is on screen, so its filters and
   * access checks apply to the file as well.
   */
  async fromList<Row extends { id: string }, Query extends PageQueryDto>({
    query,
    list,
    ...file
  }: ExportBase<Row> & {
    query: Query;
    list: (query: Query) => Promise<Page<Row>>;
  }): Promise<StreamableFile> {
    // By id, because rows can move to the next page while this runs
    const rows = new Map<string, Row>();
    for (let page = 1, total = 1; (page - 1) * BATCH_SIZE < total; page += 1) {
      const result = await list({ ...query, page, pageSize: BATCH_SIZE });
      total = result.total;
      if (total > MAX_ROWS) {
        throw new AppException(
          'BAD_REQUEST',
          `This is more than ${MAX_ROWS.toLocaleString('en')} rows. Use the filters to save it in parts.`,
        );
      }
      for (const row of result.items) rows.set(row.id, row);
    }
    const filters = Object.fromEntries(
      Object.entries(query).filter(([key]) => !PAGING.has(key)),
    );
    return this.fromRows({ ...file, rows: [...rows.values()], filters });
  }

  async fromRows<Row>({
    name,
    format,
    columns,
    rows,
    filters,
  }: ExportBase<Row> & {
    rows: Row[];
    filters: object;
  }): Promise<StreamableFile> {
    const titles = columns.map(({ title }) => title);
    const cells = rows.map((row) => columns.map(({ value }) => value(row)));
    const data =
      format === 'csv'
        ? writeCsv(titles, cells)
        : await writeSpreadsheet(titles, cells);
    await this.audit.record({
      action: 'data.exported',
      entityType: 'export',
      after: { list: name, format, rows: rows.length, filters },
    });
    return new StreamableFile(data, {
      type: MIME_TYPES[format],
      disposition: `attachment; filename="${name}-${today()}.${format}"`,
    });
  }
}
