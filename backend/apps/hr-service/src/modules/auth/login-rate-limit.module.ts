import { Module } from '@nestjs/common';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { createHash } from 'node:crypto';

@Module({
  imports: [ThrottlerModule.forRoot([{
    ttl: 60_000,
    limit: 5,
    blockDuration: 60_000,
    skipIf: context => context.getHandler().name === 'login'
      && context.switchToHttp().getRequest<{ body?: { portal?: unknown } }>().body?.portal === 'hr',
    getTracker: request => {
      const value: unknown = request.body?.email;
      const email = typeof value === 'string' && value.length <= 150 ? value.trim().toLowerCase() : 'invalid-login';
      return createHash('sha256').update(email).digest('hex');
    },
  }])],
  providers: [ThrottlerGuard],
  exports: [ThrottlerGuard],
})
export class HrLoginRateLimitModule {}
