import { parseIdCursor } from '../../../../../libs/contracts/id-cursor';
import sharp from 'sharp';
import { BadGatewayException, BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, StreamableFile, UnauthorizedException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Prisma } from '../../../../../generated/attendance';
import type { Identity } from '../../../../../libs/contracts/identity';
import { AttendanceDatabase } from '../../infrastructure/database/database.module';
import { PhotoStore } from '../../infrastructure/photos/photo.module';
import { businessDate } from './utils/business-date';

const publicAttendance = { id: true, employeeId: true, attendanceDate: true, submittedAt: true } as const;

@Injectable()
export class AttendanceService {
  private readonly logger = new Logger(AttendanceService.name);
  private readonly zone = process.env.BUSINESS_TIME_ZONE ?? 'Asia/Jakarta';
  constructor(private readonly db: AttendanceDatabase, private readonly photos: PhotoStore) {}

  async authorize(authorization: string | undefined, role: Identity['role']): Promise<Identity> {
    if (!authorization) throw new UnauthorizedException();
    let response: Response;
    try {
      response = await fetch(new URL('/internal/identity', process.env.HR_SERVICE_URL ?? 'http://127.0.0.1:3001'), {
        headers: { authorization }, signal: AbortSignal.timeout(3000), redirect: 'error',
      });
    } catch { throw new BadGatewayException('Layanan HR tidak tersedia'); }
    if (response.status === 401) throw new UnauthorizedException();
    if (!response.ok) throw new BadGatewayException('Layanan HR tidak tersedia');
    const identity = await response.json() as Identity;
    if (identity.role !== role) throw new ForbiddenException();
    return identity;
  }

  async submit(authorization: string | undefined, file?: Express.Multer.File) {
    const { employeeId } = await this.authorize(authorization, 'EMPLOYEE');
    if (!employeeId) throw new UnauthorizedException();
    const buffer = file?.buffer;
    if (!buffer?.length) throw new BadRequestException('Foto wajib diunggah');
    const photoType = buffer.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) ? 'image/png'
      : buffer.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex')) ? 'image/jpeg'
      : buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP' ? 'image/webp' : null;
    if (!photoType) throw new BadRequestException('Foto harus berformat JPEG, PNG, atau WebP');
    try {
      await sharp(buffer, { failOn: 'warning', limitInputPixels: 24_000_000 }).stats();
    } catch {
      throw new BadRequestException('Foto rusak atau dimensi terlalu besar');
    }
    const submittedAt = new Date();
    const attendanceDate = businessDate(submittedAt, this.zone);
    const photoKey = randomUUID();
    await this.photos.put(photoKey, buffer);
    try {
      return await this.db.attendance.create({ data: { employeeId, attendanceDate, submittedAt, photoKey, photoType }, select: publicAttendance });
    } catch (error) {
      try {
        await this.photos.remove(photoKey);
      } catch (cleanupError) {
        this.logger.error(`Gagal menghapus foto ${photoKey}`, cleanupError);
      }
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Sudah absen pada tanggal ini');
      }
      throw error;
    }
  }

  async list(authorization: string | undefined, before: unknown) {
    await this.authorize(authorization, 'HR_ADMIN');
    const cursor = parseIdCursor(before);
    const rows = await this.db.attendance.findMany({ where: cursor === undefined ? {} : { id: { lt: cursor } }, orderBy: { id: 'desc' }, take: 51, select: publicAttendance });
    const items = rows.slice(0, 50);
    return { items, nextCursor: rows.length > 50 ? items[49].id : null };
  }

  async photo(authorization: string | undefined, id: number) {
    await this.authorize(authorization, 'HR_ADMIN');
    const row = await this.db.attendance.findUnique({ where: { id }, select: { photoKey: true, photoType: true } });
    if (!row) throw new NotFoundException();
    return new StreamableFile(await this.photos.get(row.photoKey), { type: row.photoType });
  }
}
