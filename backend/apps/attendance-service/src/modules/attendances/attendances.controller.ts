import { Controller, Get, Headers, Param, ParseIntPipe, Post, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { enforcePhotoSize, PHOTO_FIELD, PHOTO_UPLOAD_LIMITS } from '../../../../../libs/contracts/photo-upload';
import { AttendanceService } from './attendances.service';

@Controller()
export class AttendancesController {
  constructor(private readonly attendance: AttendanceService) {}

  @Post('attendances')
  @UseInterceptors(FileInterceptor(PHOTO_FIELD, { limits: PHOTO_UPLOAD_LIMITS }))
  submit(@Headers('authorization') auth: string | undefined, @UploadedFile() file?: Express.Multer.File) {
    enforcePhotoSize(file?.size);
    return this.attendance.submit(auth, file);
  }

  @Get('attendances')
  list(@Headers('authorization') auth: string | undefined, @Query('before') before?: string) {
    return this.attendance.list(auth, before);
  }

  @Get('attendances/:id/photo')
  photo(@Headers('authorization') auth: string | undefined, @Param('id', ParseIntPipe) id: number) {
    return this.attendance.photo(auth, id);
  }
}
