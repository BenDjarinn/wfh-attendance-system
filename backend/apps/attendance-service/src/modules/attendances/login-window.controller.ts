import { BadRequestException, Controller, Get, Param, ParseIntPipe, UseGuards } from '@nestjs/common';
import { InternalServiceGuard } from '../../common/guards/internal-service.guard';
import { LoginWindowService } from './login-window.service';

@Controller('internal/employees')
@UseGuards(InternalServiceGuard)
export class LoginWindowController {
  constructor(private readonly windows: LoginWindowService) {}
  @Get(':id/login-window')
  get(@Param('id', ParseIntPipe) id: number) {
    if (!Number.isSafeInteger(id) || id <= 0) throw new BadRequestException('ID karyawan tidak valid');
    return this.windows.get(id);
  }
}
