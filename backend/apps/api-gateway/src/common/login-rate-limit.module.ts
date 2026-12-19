import { Module } from '@nestjs/common';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';

@Module({
  imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: 10, blockDuration: 60_000,
    skipIf: context => context.getHandler().name === 'login'
      && context.switchToHttp().getRequest<{ body?: { portal?: unknown } }>().body?.portal === 'hr',
  }])],
  providers: [ThrottlerGuard],
  exports: [ThrottlerGuard],
})
export class GatewayLoginRateLimitModule {}
