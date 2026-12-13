import { Injectable, Logger } from '@nestjs/common';
import { ENV } from '../../config/env.config';
import { AppException } from '../errors/app.exception';

const TIMEOUT_MS = 90_000;

/** A page and the images and fonts next to it, by file name. */
export type HtmlBundle = { html: string; files: Map<string, Buffer> };

/**
 * Turns HTML into PDF or PNG with Gotenberg. The HTML must carry its own
 * Content-Security-Policy; see renderDocument() in the designs module.
 */
@Injectable()
export class PdfService {
  private readonly logger = new Logger(PdfService.name);

  toPdf(
    bundle: HtmlBundle,
    size: { widthMm: number; heightMm: number },
  ): Promise<Buffer> {
    return this.convert('convert', bundle, {
      paperWidth: `${size.widthMm}mm`,
      paperHeight: `${size.heightMm}mm`,
      marginTop: '0',
      marginBottom: '0',
      marginLeft: '0',
      marginRight: '0',
      printBackground: 'true',
      preferCssPageSize: 'true',
    });
  }

  toPng(
    bundle: HtmlBundle,
    size: { width: number; height: number },
  ): Promise<Buffer> {
    return this.convert('screenshot', bundle, {
      width: String(size.width),
      height: String(size.height),
      clip: 'true',
      format: 'png',
    });
  }

  private async convert(
    route: 'convert' | 'screenshot',
    { html, files }: HtmlBundle,
    fields: Record<string, string>,
  ): Promise<Buffer> {
    const form = new FormData();
    form.append('files', new Blob([html], { type: 'text/html' }), 'index.html');
    for (const [name, data] of files) {
      form.append('files', new Blob([new Uint8Array(data)]), name);
    }
    for (const [name, value] of Object.entries(fields)) {
      form.append(name, value);
    }
    try {
      const response = await fetch(
        `${ENV.GOTENBERG_URL}/forms/chromium/${route}/html`,
        {
          method: 'POST',
          body: form,
          signal: AbortSignal.timeout(TIMEOUT_MS),
        },
      );
      if (!response.ok) {
        throw new Error(`${response.status}: ${await response.text()}`);
      }
      return Buffer.from(await response.arrayBuffer());
    } catch (error) {
      this.logger.error({ err: error }, 'Gotenberg failed');
      throw new AppException('PDF_FAILED');
    }
  }
}
