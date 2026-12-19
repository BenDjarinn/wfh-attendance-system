import { BadRequestException } from '@nestjs/common';

export function parseIdCursor(value: unknown): number | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !/^[1-9]\d{0,9}$/.test(value) || Number(value) > 2147483647) {
    throw new BadRequestException('Cursor tidak valid');
  }
  return Number(value);
}
