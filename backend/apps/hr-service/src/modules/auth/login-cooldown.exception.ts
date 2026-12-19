import { HttpException, HttpStatus } from '@nestjs/common';
import { EMPLOYEE_LOGIN_COOLDOWN } from '../../../../../libs/contracts/login-window';

export class LoginCooldownException extends HttpException {
  constructor(readonly retryAt: string) {
    super({ statusCode: HttpStatus.TOO_MANY_REQUESTS, code: EMPLOYEE_LOGIN_COOLDOWN,
      message: 'Kamu sudah absen. Login kembali tersedia 24 jam setelah absensi terakhir.', retryAt }, HttpStatus.TOO_MANY_REQUESTS);
  }
}
