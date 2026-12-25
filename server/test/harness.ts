import { DiscoveryModule } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import type {
  PersonType,
  Prisma,
  Role,
  User,
} from '../generated/prisma/client';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import { Grant, parseGrant } from '../src/common/permissions';
import { Mail, MailService } from '../src/common/mail/mail.service';
import { HtmlBundle, PdfService } from '../src/common/pdf/pdf.service';
import { hashPassword } from '../src/modules/auth/password';
import {
  PERSON_FIELD_KEYS,
  PERSON_FIELDS,
} from '../src/modules/people/person-fields';
import { PrismaService } from '../src/prisma/prisma.service';

export const ORIGIN = 'http://localhost:5175';
export const PASSWORD = 'correct horse battery';

export type Browser = ReturnType<typeof request.agent>;

export class Harness {
  readonly sentMail: Mail[] = [];
  /** What was sent to Gotenberg, unless the real one is used. */
  readonly printed: HtmlBundle[] = [];
  /** Set to make the next emails fail. */
  mailError: Error | null = null;
  app: NestExpressApplication;
  prisma: PrismaService;

  static async start({ realPdf = false } = {}): Promise<Harness> {
    const harness = new Harness();
    const builder = Test.createTestingModule({
      imports: [AppModule, DiscoveryModule],
    })
      .overrideProvider(MailService)
      .useValue({
        send: (mail: Mail): Promise<void> => {
          if (harness.mailError) return Promise.reject(harness.mailError);
          harness.sentMail.push(mail);
          return Promise.resolve();
        },
      });
    if (!realPdf) {
      const print = (bundle: HtmlBundle): Promise<Buffer> => {
        harness.printed.push(bundle);
        return Promise.resolve(Buffer.from('%PDF-fake'));
      };
      builder
        .overrideProvider(PdfService)
        .useValue({ toPdf: print, toPng: print });
    }
    const module = await builder.compile();
    harness.app = module.createNestApplication<NestExpressApplication>();
    configureApp(harness.app);
    // Otherwise supertest opens a new port on all addresses for each request,
    // and another program using that port on 127.0.0.1 gets the request instead
    await harness.app.listen(0, '127.0.0.1');
    harness.prisma = harness.app.get(PrismaService);
    return harness;
  }

  async reset(): Promise<void> {
    this.sentMail.length = 0;
    this.printed.length = 0;
    this.mailError = null;
    await this.prisma
      .$executeRaw`TRUNCATE users, audit_logs, roles, settings, departments, programs, program_levels, academic_sessions, person_types, card_types, designs, cards, vouchers, devices, scans, notifications, person_drafts, holidays RESTART IDENTITY CASCADE`;
  }

  createRole(permissions: Grant[] | 'all'): Promise<Role> {
    const isSuper = permissions === 'all';
    return this.prisma.role.create({
      data: {
        name: `Role ${randomUUID()}`,
        isSuper,
        permissions: {
          create: isSuper ? [] : permissions.map(parseGrant),
        },
      },
    });
  }

  /** A type that requires an ID number and, optionally, everything else. */
  createPersonType(
    data: Partial<Prisma.PersonTypeCreateInput> = {},
  ): Promise<PersonType> {
    const key = `type-${randomUUID()}`;
    return this.prisma.personType.create({
      data: {
        key,
        name: key,
        pluralName: `${key}s`,
        fields: PERSON_FIELD_KEYS.map((field) => ({
          field,
          use: field === 'identifier' ? 'required' : 'optional',
          label: PERSON_FIELDS[field].label,
          mask: field === 'nationalId' ? '#####-#######-#' : null,
        })),
        ...data,
      },
    });
  }

  /** Signs in a new user who has exactly these permissions. */
  async signInWith(
    permissions: Grant[],
  ): Promise<{ user: User; browser: Browser }> {
    const role = await this.createRole(permissions);
    const user = await this.createUser({}, [role]);
    return { user, browser: await this.signIn(user) };
  }

  async createUser(
    data: Partial<User> = {},
    roles: Role[] = [],
  ): Promise<User> {
    const id = randomUUID();
    return this.prisma.user.create({
      data: {
        id,
        email: `${id}@example.com`,
        firstName: 'Test',
        lastName: 'User',
        passwordHash: await hashPassword(PASSWORD),
        ...data,
        roles: { create: roles.map((role) => ({ roleId: role.id })) },
      },
    });
  }

  /** A browser-like client: keeps cookies and sends the allowed Origin. */
  browser(): Browser {
    return request
      .agent(this.app.getHttpServer())
      .set('Origin', ORIGIN)
      .set('User-Agent', 'jest');
  }

  lastCode(): string {
    const code = /Code: (\d{6})/.exec(this.sentMail.at(-1)?.text ?? '');
    if (!code) throw new Error('No sign-in code was emailed');
    return code[1];
  }

  /** The token in the newest emailed link to this address. */
  lastLink(email: string): string {
    const mail = this.sentMail.findLast(({ to }) => to === email);
    const token = /set-password#(\S+)/.exec(mail?.text ?? '');
    if (!token) throw new Error('No password link was emailed');
    return token[1];
  }

  async signIn(user: User, browser = this.browser()): Promise<Browser> {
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
