import { Injectable } from '@nestjs/common';
import { AttendanceDatabase } from '../../infrastructure/database/database.module';
import type { LoginWindow } from '../../../../../libs/contracts/login-window';
import { nextLoginAt } from './utils/login-window';

@Injectable()
export class LoginWindowService {
  constructor(private readonly db: AttendanceDatabase) {}
  async get(employeeId: number): Promise<LoginWindow> {
    const last = await this.db.attendance.findFirst({ where: { employeeId }, orderBy: { submittedAt: 'desc' }, select: { submittedAt: true } });
    return { retryAt: nextLoginAt(last?.submittedAt ?? null, new Date()) };
  }
}
