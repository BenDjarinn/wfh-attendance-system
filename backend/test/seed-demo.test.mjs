import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seedDemo } from '../scripts/seed-demo-data.mjs';

test('demo seed never updates, resets or reactivates existing accounts', async () => {
  const env = { DEMO_HR_PASSWORD: 'synthetic-password-2026', DEMO_EMPLOYEE_PASSWORD: 'synthetic-password-2026' };
  const original = [
    { id: 1, email: 'hr.demo@example.test', role: 'HR_ADMIN', passwordHash: 'old-hash', active: false },
    { id: 2, email: 'karyawan.demo@example.test', role: 'EMPLOYEE', passwordHash: 'employee-hash', active: false, employee: { id: 8 } },
  ];
  const before = structuredClone(original);
  const db = { $transaction: fn => fn({ user: { findUnique: ({ where }) => original.find(row => row.email === where.email) } }) };
  const result = await seedDemo(db, () => { throw new Error('No hash/write expected'); }, env);
  assert.deepEqual(result, { created: 0, skipped: 2 });
  assert.deepEqual(original, before);
});
