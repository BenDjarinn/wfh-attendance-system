import { PrismaClient } from '../dist/generated/hr/index.js';
import passwords from '../dist/apps/hr-service/src/modules/auth/utils/password.js';
import { seedDemo } from './seed-demo-data.mjs';

if (process.env.DEMO_SEED_ENABLED !== 'true') {
  console.error('Seed demo dinonaktifkan. Set DEMO_SEED_ENABLED=true secara eksplisit.');
  process.exitCode = 1;
} else {
  const db = new PrismaClient();
  try {
    const result = await seedDemo(db, passwords.hashPassword, process.env);
    console.log(`Seed demo selesai: ${result.created} akun baru; ${result.skipped} akun existing tetap utuh.`);
  } catch {
    console.error('Seed demo gagal. Periksa konfigurasi dan konflik akun/NIP; akun lama tidak diperbarui.');
    process.exitCode = 1;
  } finally { await db.$disconnect(); }
}
