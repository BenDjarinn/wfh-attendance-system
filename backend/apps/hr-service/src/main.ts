import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }));
  await app.init();
  app.enableShutdownHooks();
  await app.listen(Number(process.env.PORT ?? 3001), process.env.BIND_HOST ?? '127.0.0.1');
}

void bootstrap();
