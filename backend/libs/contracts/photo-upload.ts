import { PayloadTooLargeException } from '@nestjs/common';

export function enforcePhotoSize(size: number | undefined): void {
  if (size !== undefined && size > MAX_PHOTO_BYTES) throw new PayloadTooLargeException('Ukuran foto maksimal 5 MiB');
}

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
export const PHOTO_FIELD = 'photo';
// Busboy rejects at its limit, so leave one byte of headroom.
export const PHOTO_UPLOAD_LIMITS = { fileSize: MAX_PHOTO_BYTES + 1, files: 1, fields: 0 };
