import { Injectable } from '@nestjs/common';
import { IsEmail, IsString, Length, Matches, MaxLength, validateSync } from 'class-validator';
import { Prisma } from '../../../../../generated/hr';
import { HrDatabase } from '../../infrastructure/database/database.module';
import { hashPassword } from './utils/password';

const messages = {
  INVALID_EMAIL: 'Email HR tidak valid atau melebihi 150 karakter.',
  INVALID_PASSWORD: 'Password harus 12–128 karakter dan tidak boleh hanya berisi spasi.',
  EMAIL_EXISTS: 'Email sudah digunakan. Akun yang ada tidak diubah.',
} as const;

export class HrProvisioningError extends Error {
  constructor(readonly code: keyof typeof messages) {
    super(messages[code]);
    this.name = 'HrProvisioningError';
  }
}

class HrEmailInput {
  @IsEmail()
  @MaxLength(150)
  email!: string;
}

class HrAccountInput extends HrEmailInput {
  @IsString()
  @Length(12, 128)
  @Matches(/\S/)
  password!: string;
}

const validationOptions = { validationError: { target: false, value: false } };

export function normalizeHrEmail(value: string): string {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (validateSync(Object.assign(new HrEmailInput(), { email }), validationOptions).length) {
    throw new HrProvisioningError('INVALID_EMAIL');
  }
  return email;
}

@Injectable()
export class HrAccountProvisioningService {
  constructor(private readonly db: HrDatabase) {}

  async checkAvailable(value: string): Promise<string> {
    const email = normalizeHrEmail(value);
    const existing = await this.db.user.findUnique({ where: { email }, select: { id: true } });
    if (existing) throw new HrProvisioningError('EMAIL_EXISTS');
    return email;
  }

  async create(input: { email: string; password: string }) {
    const email = normalizeHrEmail(input.email);
    if (validateSync(Object.assign(new HrAccountInput(), { email, password: input.password }), validationOptions).length) {
      throw new HrProvisioningError('INVALID_PASSWORD');
    }
    await this.checkAvailable(email);
    const passwordHash = await hashPassword(input.password);
    try {
      return await this.db.user.create({
        data: { email, passwordHash, role: 'HR_ADMIN', active: true },
        select: { id: true, email: true, role: true, active: true },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new HrProvisioningError('EMAIL_EXISTS');
      }
      throw error;
    }
  }
}
