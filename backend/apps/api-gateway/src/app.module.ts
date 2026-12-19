import { Module } from '@nestjs/common';
import { GatewayController } from './gateway.controller';
import { UpstreamModule } from './infrastructure/upstream/upstream.module';
import { GatewayLoginRateLimitModule } from './common/login-rate-limit.module';

@Module({ imports: [UpstreamModule, GatewayLoginRateLimitModule], controllers: [GatewayController] })
export class AppModule {}
