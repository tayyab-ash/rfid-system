import { Global, Module } from '@nestjs/common';
import { AuditService } from './audit/audit.service';
import { MailService } from './mail/mail.service';
import { StorageService } from './storage/storage.service';

/** Services any module can inject. */
@Global()
@Module({
  providers: [AuditService, MailService, StorageService],
  exports: [AuditService, MailService, StorageService],
})
export class CommonModule {}
