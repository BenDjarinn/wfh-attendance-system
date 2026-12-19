import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { INTERNAL_API_KEY_HEADER } from '../../../../../libs/contracts/login-window';
import { LoginCooldownException } from './login-cooldown.exception';

@Injectable()
export class LoginEligibilityService {
  private readonly attendance = process.env.ATTENDANCE_SERVICE_URL ?? 'http://127.0.0.1:3002';
  private readonly secret: string;
  constructor() {
    const secret = process.env.INTERNAL_API_KEY;
    if (!secret || Buffer.byteLength(secret) < 32) throw new Error('INTERNAL_API_KEY must be at least 32 bytes');
    this.secret = secret;
  }
  async assertAllowed(employeeId: number) {
    let retryAt: string | null;
    try {
      const response = await fetch(new URL(`/internal/employees/${employeeId}/login-window`, this.attendance), {
        headers: { [INTERNAL_API_KEY_HEADER]: this.secret }, redirect: 'error', signal: AbortSignal.timeout(3000),
      });
      if (!response.ok) throw new Error('Login window unavailable');
      const data: unknown = await response.json();
      if (!data || typeof data !== 'object' || !('retryAt' in data)
        || (data.retryAt !== null && (typeof data.retryAt !== 'string' || !Number.isFinite(Date.parse(data.retryAt))))) throw new Error('Invalid login window');
      retryAt = data.retryAt as string | null;
    } catch { throw new ServiceUnavailableException('Status absensi belum dapat diperiksa. Coba login lagi nanti.'); }
    if (retryAt && Date.parse(retryAt) > Date.now()) throw new LoginCooldownException(retryAt);
  }
}
