import { Module } from '@nestjs/common';
import { HrDatabaseModule } from '../../infrastructure/database/database.module';
import { AuthModule } from '../auth/auth.module';
import { EmployeesController } from './employees.controller';
import { EmployeesService } from './employees.service';

@Module({ imports: [HrDatabaseModule, AuthModule], controllers: [EmployeesController], providers: [EmployeesService] })
export class EmployeesModule {}
