import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';
import { AttendancesModule } from './modules/attendances/attendances.module';

@Module({ imports: [AttendancesModule], controllers: [HealthController] })
export class AppModule {}
