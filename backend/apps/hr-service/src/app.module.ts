import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';
import { AuthModule } from './modules/auth/auth.module';
import { EmployeesModule } from './modules/employees/employees.module';

@Module({ imports: [AuthModule, EmployeesModule], controllers: [HealthController] })
export class AppModule {}
