import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { createHash, timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';
import { INTERNAL_API_KEY_HEADER } from '../../../../../libs/contracts/login-window';

@Injectable()
export class InternalServiceGuard implements CanActivate {
  private readonly expected: Buffer;
  constructor() {
    const secret = process.env.INTERNAL_API_KEY;
    if (!secret || Buffer.byteLength(secret) < 32) throw new Error('INTERNAL_API_KEY must be at least 32 bytes');
    this.expected = createHash('sha256').update(secret).digest();
  }
  canActivate(context: ExecutionContext) {
    const value = context.switchToHttp().getRequest<Request>().get(INTERNAL_API_KEY_HEADER);
    if (!value || !timingSafeEqual(this.expected, createHash('sha256').update(value).digest())) throw new UnauthorizedException();
    return true;
  }
}
