import { Global, Module } from '@nestjs/common';
import { AuditService } from './audit/audit.service';
import { MailService } from './mail/mail.service';

/** Services any module can inject. */
@Global()
@Module({
  providers: [AuditService, MailService],
  exports: [AuditService, MailService],
})
export class CommonModule {}
