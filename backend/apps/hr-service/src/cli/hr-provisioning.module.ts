import { Module } from '@nestjs/common';
import { HrDatabaseModule } from '../infrastructure/database/database.module';
import { HrAccountProvisioningService } from '../modules/auth/hr-account-provisioning.service';

// Dedicated composition root: no HTTP controller, JWT module, or startup seeding.
@Module({ imports: [HrDatabaseModule], providers: [HrAccountProvisioningService] })
export class HrProvisioningModule {}
