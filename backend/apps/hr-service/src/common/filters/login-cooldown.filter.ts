import { ArgumentsHost, Catch, ExceptionFilter } from '@nestjs/common';
import type { Response } from 'express';
import { LoginCooldownException } from '../../modules/auth/login-cooldown.exception';

@Catch(LoginCooldownException)
export class LoginCooldownFilter implements ExceptionFilter<LoginCooldownException> {
  catch(exception: LoginCooldownException, host: ArgumentsHost) {
    const seconds = Math.max(1, Math.ceil((Date.parse(exception.retryAt) - Date.now()) / 1000));
    host.switchToHttp().getResponse<Response>()
      .set('Retry-After', String(seconds)).set('Cache-Control', 'no-store')
      .status(exception.getStatus()).json(exception.getResponse());
  }
}
