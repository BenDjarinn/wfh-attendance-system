import 'reflect-metadata';
import { loadEnvFile } from 'node:process';
import { resolve } from 'node:path';
import { NestFactory } from '@nestjs/core';
import type { INestApplicationContext } from '@nestjs/common';
import { HrAccountProvisioningService, HrProvisioningError, normalizeHrEmail } from '../modules/auth/hr-account-provisioning.service';
import { HrProvisioningModule } from './hr-provisioning.module';
import { AdminCliInputError, parseAdminArguments, readConfirmedPassword } from './terminal';

async function main() {
  const options = parseAdminArguments(process.argv.slice(2));
  if (options.help) {
    console.log('Administrator lokal: npm run hr:create -- --email <email> [--dry-run]');
    console.log('Password diketik tersembunyi dua kali. Email terdaftar selalu ditolak; tidak ada update/reset/reaktivasi.');
    return;
  }
  const email = normalizeHrEmail(options.email);
  try { loadEnvFile(resolve(__dirname, '../../../../..', '.env')); }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
  if (!process.env.HR_DATABASE_URL) throw new AdminCliInputError('HR_DATABASE_URL belum dikonfigurasi pada environment lokal atau backend/.env.');
  if (!options.dryRun && (!process.stdin.isTTY || !process.stdout.isTTY)) {
    throw new AdminCliInputError('Pembuatan akun memerlukan terminal interaktif. Gunakan --dry-run untuk pemeriksaan tanpa penulisan.');
  }
  let app: INestApplicationContext | undefined;
  try {
    app = await NestFactory.createApplicationContext(HrProvisioningModule, { logger: false, abortOnError: false });
    const accounts = app.get(HrAccountProvisioningService);
    await accounts.checkAvailable(email);
    if (options.dryRun) {
      console.log('Dry-run lulus: email tersedia. Tidak ada akun yang dibuat.');
      return;
    }
    let password = await readConfirmedPassword();
    try {
      const account = await accounts.create({ email, password });
      console.log(`Akun HR baru berhasil dibuat (ID ${account.id}). Password tidak ditampilkan atau disimpan oleh CLI.`);
    } finally { password = ''; }
  } finally { await app?.close(); }
}

void main().catch(error => {
  if (error instanceof AdminCliInputError || error instanceof HrProvisioningError) {
    console.error(error.message);
    process.exitCode = error instanceof AdminCliInputError && error.cancelled ? 130 : 1;
  } else {
    console.error('Pembuatan akun HR gagal. Periksa konfigurasi dan koneksi database; jangan kirim kredensial ke log atau chat.');
    process.exitCode = 1;
  }
});
