import { BadRequestException, Body, ConflictException, Controller, Header, InternalServerErrorException, Post, UseGuards } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { RegisterHrDto } from '../../../../../libs/contracts/register-hr.dto';
import { HrAccountProvisioningService, HrProvisioningError } from './hr-account-provisioning.service';

@Controller('hr')
export class HrRegistrationController {
  constructor(private readonly accounts: HrAccountProvisioningService) {}

  @Post('register')
  @Header('Cache-Control', 'no-store')
  @UseGuards(ThrottlerGuard)
  async register(@Body() input: RegisterHrDto) {
    if (input.password !== input.confirmPassword) {
      throw new BadRequestException('Konfirmasi kata sandi tidak cocok.');
    }
    try {
      return await this.accounts.create({ email: input.email, password: input.password });
    } catch (error) {
      if (error instanceof HrProvisioningError) {
        if (error.code === 'EMAIL_EXISTS') throw new ConflictException(error.message);
        throw new BadRequestException(error.message);
      }
      // Do not expose/log raw database errors containing account input or hashes.
      throw new InternalServerErrorException('Pendaftaran belum tersedia. Coba lagi nanti.');
    }
  }
}
