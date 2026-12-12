import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import type { User } from '../generated/prisma/client';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import { Mail, MailService } from '../src/common/mail/mail.service';
import { hashPassword } from '../src/modules/auth/password';
import { PrismaService } from '../src/prisma/prisma.service';

export const ORIGIN = 'http://localhost:5175';
export const PASSWORD = 'correct horse battery';

export class Harness {
  readonly sentMail: Mail[] = [];
  /** Set to make the next emails fail. */
  mailError: Error | null = null;
  app: NestExpressApplication;
  prisma: PrismaService;

  static async start(): Promise<Harness> {
    const harness = new Harness();
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(MailService)
      .useValue({
        send: (mail: Mail): Promise<void> => {
          if (harness.mailError) return Promise.reject(harness.mailError);
          harness.sentMail.push(mail);
          return Promise.resolve();
        },
      })
      .compile();
    harness.app = module.createNestApplication<NestExpressApplication>();
    configureApp(harness.app);
    await harness.app.init();
    harness.prisma = harness.app.get(PrismaService);
    return harness;
  }

  async reset(): Promise<void> {
    this.sentMail.length = 0;
    this.mailError = null;
    await this.prisma
      .$executeRaw`TRUNCATE users, audit_logs RESTART IDENTITY CASCADE`;
  }

  async createUser(data: Partial<User> = {}): Promise<User> {
    const id = randomUUID();
    return this.prisma.user.create({
      data: {
        id,
        email: `${id}@example.com`,
        username: id,
        firstName: 'Test',
        lastName: 'User',
        passwordHash: await hashPassword(PASSWORD),
        ...data,
      },
    });
  }

  /** A browser-like client: keeps cookies and sends the allowed Origin. */
  browser(): ReturnType<typeof request.agent> {
    return request
      .agent(this.app.getHttpServer())
      .set('Origin', ORIGIN)
      .set('User-Agent', 'jest');
  }

  lastCode(): string {
    const code = /sign in: (\d{6})/.exec(this.sentMail.at(-1)?.text ?? '');
    if (!code) throw new Error('No sign-in code was emailed');
    return code[1];
  }

  async signIn(
    user: User,
    browser = this.browser(),
  ): Promise<ReturnType<typeof request.agent>> {
    await browser
      .post('/api/v1/auth/sign-in')
      .send({ email: user.email, password: PASSWORD })
      .expect(200);
    await browser
      .post('/api/v1/auth/verify-otp')
      .send({ otp: this.lastCode() })
      .expect(204);
    return browser;
  }
}

/** Reads one cookie value out of a response's Set-Cookie headers. */
export function cookieFrom(
  response: request.Response,
  name: string,
): string | undefined {
  const headers = (response.headers['set-cookie'] ?? []) as unknown as string[];
  return headers
    .find((header) => header.startsWith(`${name}=`))
    ?.split(';')[0]
    .slice(name.length + 1);
}
