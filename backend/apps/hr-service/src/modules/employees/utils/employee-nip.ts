import { ServiceUnavailableException } from '@nestjs/common';
import { Prisma, PrismaClient } from '../../../../../../generated/hr';

const MAX_NIP_NUMBER = 999_999_999;

export async function allocateEmployeeNip(tx: Prisma.TransactionClient): Promise<string> {
  // UPDATE holds the counter row lock until the surrounding transaction commits.
  const updated = await tx.employeeNipSequence.updateMany({
    where: { id: 1, lastValue: { lt: MAX_NIP_NUMBER } }, data: { lastValue: { increment: 1 } },
  });
  if (updated.count !== 1) throw new ServiceUnavailableException('Nomor NIP belum dapat dibuat. Hubungi administrator.');
  const counter = await tx.employeeNipSequence.findUniqueOrThrow({ where: { id: 1 }, select: { lastValue: true } });
  return `EMP${String(counter.lastValue).padStart(9, '0')}`;
}

export async function withEmployeeNip<T>(db: PrismaClient, create: (tx: Prisma.TransactionClient, nip: string) => Promise<T>): Promise<T> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try { return await db.$transaction(async tx => create(tx, await allocateEmployeeNip(tx))); }
    catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2034') throw error;
    }
  }
  throw new ServiceUnavailableException('Pembuatan karyawan sedang sibuk. Coba lagi.');
}
