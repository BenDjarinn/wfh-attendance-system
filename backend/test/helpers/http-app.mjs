import 'reflect-metadata';
import { Module, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

export async function startHttpApp({ controllers, providers, imports = [], validation = true }) {
  class HttpFixtureModule {}
  Module({ imports, controllers, providers })(HttpFixtureModule);
  const app = await NestFactory.create(HttpFixtureModule, { logger: false, abortOnError: false });
  try {
    if (validation) app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }));
    await app.listen(0, '127.0.0.1');
    return { app, url: await app.getUrl() };
  } catch (error) {
    await app.close();
    throw error;
  }
}

export async function request(base, path, { token, method = 'GET', body, headers = {} } = {}) {
  const requestHeaders = new Headers(headers);
  if (token) requestHeaders.set('Authorization', token);
  if (body !== undefined && !(body instanceof FormData) && typeof body !== 'string') {
    requestHeaders.set('Content-Type', 'application/json');
    body = JSON.stringify(body);
  }
  const response = await fetch(new URL(path, base), { method, headers: requestHeaders, body, signal: AbortSignal.timeout(10_000) });
  const bytes = Buffer.from(await response.arrayBuffer());
  let data;
  if (response.headers.get('content-type')?.includes('application/json')) data = JSON.parse(bytes.toString());
  return { status: response.status, headers: response.headers, bytes, data };
}
