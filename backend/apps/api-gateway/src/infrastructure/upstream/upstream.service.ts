import { BadGatewayException, Injectable } from '@nestjs/common';
import type { Response as ExpressResponse } from 'express';

@Injectable()
export class UpstreamService {
  readonly hr = process.env.HR_SERVICE_URL ?? 'http://127.0.0.1:3001';
  readonly attendance = process.env.ATTENDANCE_SERVICE_URL ?? 'http://127.0.0.1:3002';

  async forward(base: string, path: string, response: ExpressResponse, method: string, auth?: string, body?: unknown) {
    const headers = new globalThis.Headers();
    if (auth) headers.set('authorization', auth);
    let payload: FormData | string | undefined;
    if (body instanceof FormData) payload = body;
    else if (body !== undefined) {
      headers.set('content-type', 'application/json');
      payload = JSON.stringify(body);
    }
    let upstream: Response;
    let bytes: ArrayBuffer;
    try {
      upstream = await fetch(new URL(path, base), { method, headers, body: payload, redirect: 'error', signal: AbortSignal.timeout(8000) });
      bytes = await upstream.arrayBuffer();
    } catch { throw new BadGatewayException('Layanan tidak tersedia'); }
    if (upstream.status >= 500) throw new BadGatewayException('Layanan tidak tersedia');
    response.set('Cache-Control', 'no-store');
    response.set('X-Content-Type-Options', 'nosniff');
    const retryAfter = upstream.headers.get('retry-after');
    if (upstream.status === 429 && retryAfter) response.set('Retry-After', retryAfter);
    response.set('Content-Type', upstream.headers.get('content-type') ?? 'application/octet-stream');
    response.status(upstream.status).send(Buffer.from(bytes));
  }
}
