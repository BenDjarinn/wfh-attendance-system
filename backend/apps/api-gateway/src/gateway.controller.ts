import { parseIdCursor } from '../../../libs/contracts/id-cursor';
import { PortalLoginDto } from '../../../libs/contracts/portal-login.dto';
import { RegisterHrDto } from '../../../libs/contracts/register-hr.dto';
import { CreateEmployeeDto } from '../../../libs/contracts/create-employee.dto';
import { UpdateEmployeeDto } from '../../../libs/contracts/update-employee.dto';
import { EmployeeProfileDto } from '../../../libs/contracts/employee-profile.dto';
import { Body, Controller, Get, Headers, Param, ParseIntPipe, Patch, Post, Query, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response as ExpressResponse } from 'express';
import { enforcePhotoSize, PHOTO_FIELD, PHOTO_UPLOAD_LIMITS } from '../../../libs/contracts/photo-upload';
import { UpstreamService } from './infrastructure/upstream/upstream.service';

@Controller()
export class GatewayController {
  constructor(private readonly upstream: UpstreamService) {}

  @Get('health')
  health() { return { status: 'ok' }; }

  @Post('login')
  @UseGuards(ThrottlerGuard)
  login(@Body() body: PortalLoginDto, @Res() res: ExpressResponse) {
    return this.upstream.forward(this.upstream.hr, '/login', res, 'POST', undefined, body);
  }

  // HR self-registration is intentionally public for the take-home demo.
  // The owning HR service always assigns HR_ADMIN and never updates existing users.
  @Post('hr/register')
  @UseGuards(ThrottlerGuard)
  registerHr(@Body() body: RegisterHrDto, @Res() res: ExpressResponse) {
    return this.upstream.forward(this.upstream.hr, '/hr/register', res, 'POST', undefined, body);
  }

  @Get('employees')
  listEmployees(@Query('before') before: unknown, @Headers('authorization') auth: string | undefined, @Res() res: ExpressResponse) {
    const cursor = parseIdCursor(before);
    const query = cursor === undefined ? '' : `?before=${cursor}`;
    return this.upstream.forward(this.upstream.hr, `/employees${query}`, res, 'GET', auth);
  }

  @Get('departments')
  departments(@Headers('authorization') auth: string | undefined, @Res() res: ExpressResponse) {
    return this.upstream.forward(this.upstream.hr, '/departments', res, 'GET', auth);
  }

  @Post('employees') create(@Body() body: CreateEmployeeDto, @Headers('authorization') auth: string | undefined, @Res() res: ExpressResponse) {
    return this.upstream.forward(this.upstream.hr, '/employees', res, 'POST', auth, body);
  }

  @Post('me/employee-profile')
  createOwnProfile(@Body() body: EmployeeProfileDto, @Headers('authorization') auth: string | undefined, @Res() res: ExpressResponse) {
    return this.upstream.forward(this.upstream.hr, '/me/employee-profile', res, 'POST', auth, body);
  }

  @Patch('employees/:id') update(@Param('id', ParseIntPipe) id: number, @Body() body: UpdateEmployeeDto, @Headers('authorization') auth: string | undefined, @Res() res: ExpressResponse) {
    return this.upstream.forward(this.upstream.hr, `/employees/${id}`, res, 'PATCH', auth, body);
  }

  @Post('attendances')
  @UseInterceptors(FileInterceptor(PHOTO_FIELD, { limits: PHOTO_UPLOAD_LIMITS }))
  submit(@UploadedFile() file: Express.Multer.File | undefined, @Headers('authorization') auth: string | undefined, @Res() res: ExpressResponse) {
    enforcePhotoSize(file?.size);
    const form = new FormData();
    if (file) form.append(PHOTO_FIELD, new Blob([new Uint8Array(file.buffer)]), 'photo');
    return this.upstream.forward(this.upstream.attendance, '/attendances', res, 'POST', auth, form);
  }

  @Get('attendances') list(@Query('before') before: unknown, @Headers('authorization') auth: string | undefined, @Res() res: ExpressResponse) {
    const cursor = parseIdCursor(before);
    return this.upstream.forward(this.upstream.attendance, `/attendances${cursor === undefined ? '' : `?before=${cursor}`}`, res, 'GET', auth);
  }

  @Get('attendances/:id/photo') photo(@Param('id', ParseIntPipe) id: number, @Headers('authorization') auth: string | undefined, @Res() res: ExpressResponse) {
    return this.upstream.forward(this.upstream.attendance, `/attendances/${id}/photo`, res, 'GET', auth);
  }
}
