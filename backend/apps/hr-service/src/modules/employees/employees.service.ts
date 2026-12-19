import { parseIdCursor } from '../../../../../libs/contracts/id-cursor';
import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { EmployeeProfileDto } from '../../../../../libs/contracts/employee-profile.dto';
import { Prisma } from '../../../../../generated/hr';
import { HrDatabase } from '../../infrastructure/database/database.module';
import { AuthService } from '../auth/auth.service';
import { CreateEmployeeDto } from '../../../../../libs/contracts/create-employee.dto';
import { UpdateEmployeeDto } from '../../../../../libs/contracts/update-employee.dto';
import { hashPassword } from '../auth/utils/password';
import { EMPLOYEE_DEPARTMENTS } from '../../../../../libs/contracts/employee-departments';
import { withEmployeeNip } from './utils/employee-nip';

const publicEmployee = {
  id: true, nip: true, fullName: true, department: true, jobTitle: true,
  phoneNumber: true, joinDate: true, user: { select: { email: true, active: true } },
} satisfies Prisma.EmployeeSelect;

@Injectable()
export class EmployeesService {
  constructor(private readonly db: HrDatabase, private readonly auth: AuthService) {}

  async createOwnProfile(input: EmployeeProfileDto, authorization?: string) {
    const actor = await this.auth.identity(authorization);
    const user = await this.db.user.findUnique({ where: { id: actor.userId }, include: { employee: { select: { id: true } } } });
    if (user?.role !== 'HR_ADMIN' || actor.role !== 'EMPLOYEE') throw new ForbiddenException();
    if (user.employee) throw new ConflictException('Profil karyawan sudah tersedia. Keluar dan masuk kembali.');
    const { joinDate, ...profile } = input;
    try {
      return await withEmployeeNip(this.db, (tx, nip) => tx.employee.create({ data: {
        ...profile, nip, joinDate: new Date(joinDate),
        user: { connect: { id: actor.userId } }, creator: { connect: { id: actor.userId } },
      }, select: publicEmployee }));
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new ConflictException('NIP atau profil karyawan sudah terdaftar');
      throw error;
    }
  }

  async listDepartments(authorization?: string) {
    await this.auth.requireHr(authorization);
    return { items: EMPLOYEE_DEPARTMENTS };
  }

  async listEmployees(before: unknown, authorization?: string) {
    await this.auth.requireHr(authorization);
    const cursor = parseIdCursor(before);
    const rows = await this.db.employee.findMany({
      where: cursor === undefined ? {} : { id: { lt: cursor } },
      orderBy: { id: 'desc' }, take: 51, select: publicEmployee,
    });
    const items = rows.slice(0, 50);
    return { items, nextCursor: rows.length > 50 ? items[49].id : null };
  }

  async createEmployee(input: CreateEmployeeDto, authorization?: string) {
    const actor = await this.auth.requireHr(authorization);
    const { email, password, joinDate, ...profile } = input;
    const passwordHash = await hashPassword(password);
    try {
      return await withEmployeeNip(this.db, (tx, nip) => tx.employee.create({
        data: {
          ...profile, nip, joinDate: new Date(joinDate),
          user: { create: { email: email.toLowerCase(), passwordHash, role: 'EMPLOYEE' } },
          creator: { connect: { id: actor.userId } },
        },
        select: publicEmployee,
      }));
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Email atau NIP sudah terdaftar');
      }
      throw error;
    }
  }

  async updateEmployee(id: number, input: UpdateEmployeeDto, authorization?: string) {
    const actor = await this.auth.requireHr(authorization);
    const { joinDate, active, email, ...profile } = input;
    try {
      return await this.db.employee.update({ where: { id }, data: {
        ...profile,
        ...(joinDate !== undefined ? { joinDate: new Date(joinDate) } : {}),
        ...(active !== undefined || email !== undefined ? { user: { update: {
          ...(active !== undefined ? { active } : {}),
          ...(email !== undefined ? { email: email.toLowerCase() } : {}),
        } } } : {}),
        editor: { connect: { id: actor.userId } },
      }, select: publicEmployee });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Email atau NIP sudah terdaftar');
      }
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
        throw new NotFoundException('Karyawan tidak ditemukan');
      }
      throw error;
    }
  }
}
