import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { HrDatabaseModule } from '../../infrastructure/database/database.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { HrLoginRateLimitModule } from './login-rate-limit.module';
import { HrRegistrationController } from './hr-registration.controller';
import { HrAccountProvisioningService } from './hr-account-provisioning.service';
import { LoginEligibilityService } from './login-eligibility.service';

@Module({ imports: [HrDatabaseModule, HrLoginRateLimitModule, JwtModule.registerAsync({ useFactory: () => {
    const secret = process.env.JWT_SECRET;
    if (!secret || Buffer.byteLength(secret) < 32) throw new Error('JWT_SECRET must be at least 32 bytes');
    return { secret, signOptions: { algorithm: 'HS256', expiresIn: '15m' } };
  }})], controllers: [AuthController, HrRegistrationController], providers: [AuthService, HrAccountProvisioningService, LoginEligibilityService], exports: [AuthService] })
export class AuthModule {}
