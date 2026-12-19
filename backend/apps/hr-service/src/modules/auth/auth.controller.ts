import { Body, Controller, Get, Headers, Post, UseFilters, UseGuards } from '@nestjs/common';
import { LoginCooldownFilter } from '../../common/filters/login-cooldown.filter';
import { ThrottlerGuard } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { PortalLoginDto } from '../../../../../libs/contracts/portal-login.dto';

@Controller()
export class AuthController {
  constructor(private readonly hr: AuthService) {}

  @Post('login')
  @UseGuards(ThrottlerGuard)
  @UseFilters(LoginCooldownFilter)
  login(@Body() body: PortalLoginDto) { return this.hr.login(body); }

  @Get('internal/identity')
  identity(@Headers('authorization') authorization?: string) { return this.hr.identity(authorization); }
}
