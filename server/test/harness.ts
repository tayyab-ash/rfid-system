import { DiscoveryModule } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import type { Role, User } from '../generated/prisma/client';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import type { Permission } from '../src/common/permissions';
import { Mail, MailService } from '../src/common/mail/mail.service';
import { hashPassword } from '../src/modules/auth/password';
import { PrismaService } from '../src/prisma/prisma.service';

export const ORIGIN = 'http://localhost:5175';
export const PASSWORD = 'correct horse battery';

export type Browser = ReturnType<typeof request.agent>;

export class Harness {
  readonly sentMail: Mail[] = [];
  /** Set to make the next emails fail. */
  mailError: Error | null = null;
  app: NestExpressApplication;
  prisma: PrismaService;

  static async start(): Promise<Harness> {
    const harness = new Harness();
    const module = await Test.createTestingModule({
      imports: [AppModule, DiscoveryModule],
    })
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
      .$executeRaw`TRUNCATE users, audit_logs, roles, settings, departments, programs, program_levels, academic_sessions RESTART IDENTITY CASCADE`;
  }

  createRole(permissions: Permission[] | 'all'): Promise<Role> {
    const isSuper = permissions === 'all';
    return this.prisma.role.create({
      data: {
        name: `Role ${randomUUID()}`,
        isSuper,
        permissions: {
          create: isSuper
            ? []
            : permissions.map((permission) => ({ permission })),
        },
      },
    });
  }

  /** Signs in a new user who has exactly these permissions. */
  async signInWith(
    permissions: Permission[],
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
