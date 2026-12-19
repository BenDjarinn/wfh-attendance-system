import { Injectable, Module, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '../../../../../generated/attendance';

@Injectable()
export class AttendanceDatabase extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  async onModuleInit() { await this.$connect(); }
  async onModuleDestroy() { await this.$disconnect(); }
}

@Module({ providers: [AttendanceDatabase], exports: [AttendanceDatabase] })
export class AttendanceDatabaseModule {}
