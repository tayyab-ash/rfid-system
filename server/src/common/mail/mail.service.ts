import { Injectable, Logger } from '@nestjs/common';
import { Resend } from 'resend';
import { ENV } from '../../config/env.config';
import { AppException } from '../errors/app.exception';

export type Mail = { to: string; subject: string; html: string; text: string };

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly resend =
    ENV.MAIL_DRIVER === 'resend' ? new Resend(ENV.RESEND_API_KEY) : null;

  async send(mail: Mail): Promise<void> {
    if (!this.resend) {
      this.logger.log(`Email to ${mail.to}: ${mail.subject}\n${mail.text}`);
      return;
    }
    const { error } = await this.resend.emails
      .send({ from: ENV.MAIL_FROM, ...mail })
      .catch((cause: unknown) => ({ error: cause }));
    if (error) {
      this.logger.error({ err: error }, 'Email could not be sent');
      throw new AppException('MAIL_FAILED');
    }
  }
}
