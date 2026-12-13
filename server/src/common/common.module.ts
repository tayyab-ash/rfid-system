import { Global, Module } from '@nestjs/common';
import { AuditService } from './audit/audit.service';
import { ExportService } from './export/export.service';
import { MailService } from './mail/mail.service';
import { PdfService } from './pdf/pdf.service';
import { StorageService } from './storage/storage.service';

/** Services any module can inject. */
@Global()
@Module({
  providers: [
    AuditService,
    ExportService,
    MailService,
    PdfService,
    StorageService,
  ],
  exports: [
    AuditService,
    ExportService,
    MailService,
    PdfService,
    StorageService,
  ],
})
export class CommonModule {}
