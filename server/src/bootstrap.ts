import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ENV, NodeEnv } from './config/env.config';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { Logger, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';

export async function bootstrap(): Promise<void> {
  const logger = new Logger(bootstrap.name);
  const app = await NestFactory.create(AppModule);
  const isDevOrTest =
    ENV.NODE_ENV === NodeEnv.DEVELOPMENT || ENV.NODE_ENV === NodeEnv.TEST;
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      hsts: isDevOrTest
        ? false
        : {
            maxAge: 31_536_000,
            includeSubDomains: true,
          },
    }),
  );

  app.use(cookieParser());

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  app.enableCors({
    origin: ENV.CORS_ORIGINS,
    credentials: true,
  });

  const config = new DocumentBuilder()
    .setTitle('RFID API')
    .setDescription('RFID API description')
    .setVersion('1.0')
    .addTag('rfid')
    .build();
  const document = SwaggerModule.createDocument(app, config);
  if (ENV.NODE_ENV !== NodeEnv.PRODUCTION) {
    SwaggerModule.setup('docs', app, document);
  }

  await app.listen(ENV.PORT);
  logger.log(`Server is running on port ${ENV.PORT}`);
}
