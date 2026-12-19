import { Injectable, Module, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '../../../../../generated/hr';

@Injectable()
export class HrDatabase extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  async onModuleInit() { await this.$connect(); }
  async onModuleDestroy() { await this.$disconnect(); }
}

@Module({ providers: [HrDatabase], exports: [HrDatabase] })
export class HrDatabaseModule {}
