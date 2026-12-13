import { Injectable } from '@nestjs/common';
import type { Design } from '../../../generated/prisma/client';
import { AuditService } from '../../common/audit/audit.service';
import { AppException } from '../../common/errors/app.exception';
import { PdfService } from '../../common/pdf/pdf.service';
import { StorageService } from '../../common/storage/storage.service';
import { PrismaService } from '../../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { designFolder, importDesign, readDesignUpload } from './design-store';
import type {
  CreateDesignDto,
  DesignDto,
  PlaceholderGroupDto,
  UpdateDesignDto,
} from './dto/design.dto';
import { PLACEHOLDER_GROUPS, sampleValues, Values } from './placeholders';
import { renderDocument, renderPages, renderPreview } from './render-design';

const INCLUDE = { cardTypes: { select: { name: true } } } as const;
type DesignRow = Design & { cardTypes: { name: string }[] };

type Upload = { name: string; data: Buffer };

const PREVIEW_WIDTH = { CARD: 480, VOUCHER: 1100 };

const toDto = (row: DesignRow): DesignDto => ({
  id: row.id,
  name: row.name,
  kind: row.kind,
  widthMm: row.widthMm,
  heightMm: row.heightMm,
  canvasWidth: row.canvasWidth,
  pageCount: renderPages(row.html, [{}]).length,
  warnings: row.warnings,
  usedBy: row.cardTypes.map(({ name }) => name),
  updatedAt: row.updatedAt,
});

/** One filled-in copy. `photo` is stored next to the page when there is one. */
export type Copy = { values: Values; photo: Buffer | null };

@Injectable()
export class DesignsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly settings: SettingsService,
    private readonly pdf: PdfService,
    private readonly audit: AuditService,
  ) {}

  async list(): Promise<DesignDto[]> {
    const rows = await this.prisma.design.findMany({
      include: INCLUDE,
      orderBy: [{ kind: 'asc' }, { name: 'asc' }],
    });
    return rows.map(toDto);
  }

  placeholders(): PlaceholderGroupDto[] {
    return PLACEHOLDER_GROUPS.map(({ title, kinds, items }) => ({
      title,
      kinds: [...kinds],
      items: items.map(({ name, label }) => ({ name, label })),
    }));
  }

  async create(dto: CreateDesignDto, upload: Upload): Promise<DesignDto> {
    const imported = await this.import(dto.kind, upload);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const row = await tx.design.create({
          data: { ...dto, ...imported },
          include: INCLUDE,
        });
        await this.audit.record(
          {
            action: 'design.created',
            entityType: 'design',
            entityId: row.id,
            after: { ...dto, fileName: upload.name },
          },
          tx,
        );
        return toDto(row);
      });
    } catch (error) {
      await this.storage.removeFolder(designFolder(imported.version));
      throw error;
    }
  }

  update(id: string, dto: UpdateDesignDto): Promise<DesignDto> {
    return this.prisma.$transaction(async (tx) => {
      const { name, widthMm, heightMm, canvasWidth } =
        await tx.design.findUniqueOrThrow({ where: { id } });
      const row = await tx.design.update({
        where: { id },
        data: dto,
        include: INCLUDE,
      });
      await this.audit.record(
        {
          action: 'design.updated',
          entityType: 'design',
          entityId: id,
          before: { name, widthMm, heightMm, canvasWidth },
          after: dto,
        },
        tx,
      );
      return toDto(row);
    });
  }

  /** Puts a new file in place of the old one. Name and uses stay. */
  async replaceFile(id: string, upload: Upload): Promise<DesignDto> {
    const before = await this.find(id);
    const imported = await this.import(before.kind, upload);
    const row = await this.prisma.$transaction(async (tx) => {
      const row = await tx.design.update({
        where: { id },
        data: imported,
        include: INCLUDE,
      });
      await this.audit.record(
        {
          action: 'design.file_replaced',
          entityType: 'design',
          entityId: id,
          after: { fileName: upload.name },
        },
        tx,
      );
      return row;
    });
    await this.storage.removeFolder(designFolder(before.version));
    return toDto(row);
  }

  async remove(id: string): Promise<void> {
    const design = await this.find(id);
    const { voucherDesignId } = await this.settings.getPayments();
    if (design.cardTypes.length > 0 || voucherDesignId === id) {
      throw new AppException(
        'CONFLICT',
        'This design is in use. Choose another one for its card types or vouchers first.',
      );
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.design.delete({ where: { id } });
      await this.audit.record(
        {
          action: 'design.deleted',
          entityType: 'design',
          entityId: id,
          before: { name: design.name },
        },
        tx,
      );
    });
    await this.storage.removeFolder(designFolder(design.version));
  }

  /** A picture of all pages, filled in with made-up details. */
  async preview(id: string): Promise<Buffer> {
    const design = await this.find(id);
    const { common, files, color } = await this.organization(design);
    // Empty samples, such as the bank, are named so their place is visible
    const samples = Object.entries(sampleValues())
      .filter(([name]) => name !== 'photo')
      .map(([name, sample]) => [name, sample || `[${name}]`]);
    const values: Values = {
      ...(Object.fromEntries(samples) as Values),
      ...nonEmpty(common),
      'brand.logo': common['brand.logo'],
    };
    const { html, width, height } = renderPreview(
      design,
      renderPages(design.html, [values]),
      color,
      PREVIEW_WIDTH[design.kind],
    );
    return this.pdf.toPng({ html, files }, { width, height });
  }

  /** One self-contained HTML file, to edit and import again. */
  async exportHtml(id: string): Promise<{ name: string; html: string }> {
    const design = await this.find(id);
    let content = `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>${design.name.replace(/[<>&]/g, '')}</title>
<meta name="page-size" content="${design.widthMm}mm ${design.heightMm}mm">
<meta name="design-width" content="${design.canvasWidth}">
<style>
${design.css}
</style>
</head>
<body>
${design.html.replaceAll('<section class="rfid-page', '<section data-page class="rfid-page')}
</body>
</html>
`;
    for (const [name, data] of await this.readAssets(design)) {
      const mime = name.startsWith('font-')
        ? `font/${name.split('.').pop()}`
        : 'image/webp';
      content = content.replaceAll(
        name,
        `data:${mime};base64,${data.toString('base64')}`,
      );
    }
    return { name: design.name, html: content };
  }

  /** Fills the design in for each copy and returns one PDF with all of them. */
  async print(design: Design, copies: Copy[]): Promise<Buffer> {
    const { common, files, color } = await this.organization(design);
    const people = copies.map(({ values, photo }, index) => {
      const name = `photo-${index}.webp`;
      if (photo) files.set(name, photo);
      return { ...common, ...values, photo: photo ? name : '' };
    });
    const pages = renderPages(design.html, people);
    return this.pdf.toPdf(
      { html: renderDocument(design, pages, color), files },
      design,
    );
  }

  private async find(id: string): Promise<DesignRow> {
    const row = await this.prisma.design.findUnique({
      where: { id },
      include: INCLUDE,
    });
    if (!row) throw new AppException('NOT_FOUND');
    return row;
  }

  private async import(
    kind: CreateDesignDto['kind'],
    { name, data }: Upload,
  ): ReturnType<typeof importDesign> {
    const { source, files, close } = await readDesignUpload(name, data);
    try {
      return await importDesign(this.storage, kind, source, files);
    } finally {
      close();
    }
  }

  private async readAssets(design: Design): Promise<Map<string, Buffer>> {
    const files = new Map<string, Buffer>();
    for (const name of design.assets) {
      const key = `${designFolder(design.version)}/${name}`;
      const data = await this.storage.read(key);
      if (data) files.set(name, data);
    }
    return files;
  }

  /** The parts that are the same on every copy. */
  private async organization(
    design: Design,
  ): Promise<{ common: Values; files: Map<string, Buffer>; color: string }> {
    const [branding, payments, logo, files] = await Promise.all([
      this.settings.getBranding(),
      this.settings.getPayments(),
      this.settings.readLogo(),
      this.readAssets(design),
    ]);
    if (logo) files.set('logo.webp', logo);
    return {
      files,
      color: branding.color,
      common: {
        'brand.name': branding.name,
        'brand.logo': logo ? 'logo.webp' : '',
        'voucher.currency': payments.currency,
        'bank.name': payments.bankName,
        'bank.accountTitle': payments.accountTitle,
        'bank.accountNumber': payments.accountNumber,
        'bank.iban': payments.iban,
      },
    };
  }
}

const nonEmpty = (values: Values): Values =>
  Object.fromEntries(Object.entries(values).filter(([, value]) => value));
