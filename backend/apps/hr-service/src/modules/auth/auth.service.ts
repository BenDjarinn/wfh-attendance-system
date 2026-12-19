import { ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Identity } from '../../../../../libs/contracts/identity';
import { HrDatabase } from '../../infrastructure/database/database.module';
import { PortalLoginDto } from '../../../../../libs/contracts/portal-login.dto';
import { verifyPassword } from './utils/password';
import { LoginEligibilityService } from './login-eligibility.service';

const dummyHash = `scrypt:${'0'.repeat(32)}:${'0'.repeat(128)}`;

@Injectable()
export class AuthService {
  constructor(private readonly db: HrDatabase, private readonly jwt: JwtService, private readonly eligibility: LoginEligibilityService) {}

  async login(input: PortalLoginDto) {
    const user = await this.db.user.findUnique({ where: { email: input.email.toLowerCase() }, include: { employee: { select: { id: true } } } });
    const matches = await verifyPassword(input.password, user?.passwordHash ?? dummyHash);
    if (!user?.active || !matches) throw new UnauthorizedException('Email atau kata sandi salah');
    const portal = input.portal ?? (user.role === 'HR_ADMIN' ? 'hr' : 'employee');
    if (portal === 'hr' && user.role !== 'HR_ADMIN') throw new ForbiddenException('Portal HRD hanya untuk akun HRD');
    if (user.role === 'EMPLOYEE' && !user.employee) throw new UnauthorizedException('Email atau kata sandi salah');
    if (portal === 'employee' && user.employee) {
      await this.eligibility.assertAllowed(user.employee.id);
    }
    return { accessToken: await this.jwt.signAsync({ sub: user.id, portal }),
      role: portal === 'employee' ? 'EMPLOYEE' : 'HR_ADMIN',
      ...(portal === 'employee' && !user.employee ? { needsEmployeeProfile: true } : {}),
    };
  }

  async identity(authorization?: string): Promise<Identity> {
    const token = /^Bearer ([^\s]+)$/i.exec(authorization ?? '')?.[1];
    if (!token) throw new UnauthorizedException();
    let sub: number;
    let portal: unknown;
    try {
      ({ sub, portal } = await this.jwt.verifyAsync<{ sub: number; portal?: unknown }>(token, { algorithms: ['HS256'] }));
    } catch {
      throw new UnauthorizedException();
    }
    if (!Number.isSafeInteger(sub) || sub <= 0) throw new UnauthorizedException();
    if (portal !== undefined && portal !== 'hr' && portal !== 'employee') throw new UnauthorizedException();
    const user = await this.db.user.findUnique({ where: { id: sub }, select: {
      id: true, role: true, active: true, employee: { select: { id: true } },
    } });
    if (!user?.active || (user.role === 'EMPLOYEE' && !user.employee)) throw new UnauthorizedException();
    if (portal === 'hr' && user.role !== 'HR_ADMIN') throw new UnauthorizedException();
    return { userId: user.id, role: portal === 'employee' ? 'EMPLOYEE' : user.role, employeeId: user.employee?.id ?? null };
  }

  async requireHr(authorization?: string) {
    const actor = await this.identity(authorization);
    if (actor.role !== 'HR_ADMIN') throw new ForbiddenException();
    return actor;
  }
}
