import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';
import { createValidationPipe } from './common/errors/validation.pipe';
import { requestContextMiddleware } from './common/request-context';
import { API_PREFIX } from './config/api.config';
import { ENV, IS_LOCAL, IS_PRODUCTION } from './config/env.config';
import { ACCESS_COOKIE } from './modules/auth/auth-cookies';

/** Shared by the server and the integration tests, so both behave the same. */
export function configureApp(app: NestExpressApplication): void {
  app.set('trust proxy', ENV.TRUST_PROXY ? 1 : false);
  app.use(
    helmet({
      hsts: !IS_LOCAL,
      // The client may run on another port or subdomain and shows our images
      crossOriginResourcePolicy: { policy: 'same-site' },
    }),
  );
  app.use(requestContextMiddleware);
  app.use(cookieParser());
  app.enableCors({
    origin: ENV.CORS_ORIGINS,
    credentials: true,
    // Lets the client read the names of downloaded files
    exposedHeaders: ['Content-Disposition'],
  });
  app.setGlobalPrefix(API_PREFIX);
  app.useGlobalPipes(createValidationPipe());
  app.enableShutdownHooks();
}

export function createApiDocument(app: NestExpressApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('RFID System API')
    .setVersion('1.0')
    .addCookieAuth(ACCESS_COOKIE)
    .build();
  return SwaggerModule.createDocument(app, config, {
    operationIdFactory: (_controller, method) => method,
  });
}

export async function createApp(): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true,
  });
  app.useLogger(app.get(Logger));
  configureApp(app);
  return app;
}

export async function bootstrap(): Promise<void> {
  const app = await createApp();
  if (!IS_PRODUCTION) SwaggerModule.setup('docs', app, createApiDocument(app));
  await app.listen(ENV.PORT);
  app.get(Logger).log(`API listening on port ${ENV.PORT}`);
}
