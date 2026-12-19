import { Module } from '@nestjs/common';
import { AttendanceDatabaseModule } from '../../infrastructure/database/database.module';
import { PhotoModule } from '../../infrastructure/photos/photo.module';
import { AttendancesController } from './attendances.controller';
import { AttendanceService } from './attendances.service';
import { LoginWindowController } from './login-window.controller';
import { LoginWindowService } from './login-window.service';
import { InternalServiceGuard } from '../../common/guards/internal-service.guard';

@Module({ imports: [AttendanceDatabaseModule, PhotoModule], controllers: [AttendancesController, LoginWindowController], providers: [AttendanceService, LoginWindowService, InternalServiceGuard] })
export class AttendancesModule {}
