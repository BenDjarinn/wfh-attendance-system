import test from 'node:test';
import assert from 'node:assert/strict';
import { hrRegistrationFixture } from './helpers/hr-registration-fixture.mjs';
import { request } from './helpers/http-app.mjs';
import nipModule from '../dist/apps/hr-service/src/modules/employees/utils/employee-nip.js';
import prisma from '../dist/generated/hr/index.js';
const profile = { fullName: 'Synthetic Employee', department: 'QA', jobTitle: 'Tester', joinDate: '2026-01-01', password: 'Synthetic-password-2026' };

test('concurrent HTTP employee creates receive distinct 12-character NIPs; failed create rolls back counter', async t => {
  const f = await hrRegistrationFixture(t);
  const token = `Bearer ${f.jwt.sign({ sub: 1 })}`;
  const create = email => request(f.edge, '/employees', { method: 'POST', token, body: { ...profile, email } });
  const results = await Promise.all(Array.from({ length: 12 }, (_, index) => create(`nip${index}@example.test`)));
  for (const result of results) { assert.equal(result.status, 201); assert.match(result.data.nip, /^EMP[0-9]{9}$/); assert.equal(result.data.nip.length, 12); }
  assert.equal(new Set(results.map(result => result.data.nip)).size, 12);
  assert.equal((await create('nip0@example.test')).status, 409);
  assert.equal((await create('after-conflict@example.test')).data.nip, 'EMP000000013');
});

test('NIP sequence resumes above reserved historical numbers and rejects exhaustion without writes', async t => {
  const f = await hrRegistrationFixture(t, { nipStart: 999999998 });
  const token = `Bearer ${f.jwt.sign({ sub: 1 })}`;
  const create = email => request(f.edge, '/employees', { method: 'POST', token, body: { ...profile, email } });
  assert.equal((await create('last@example.test')).data.nip, 'EMP999999999');
  assert.equal((await create('overflow@example.test')).status, 502); // Gateway maps internal503 to generic502.
  assert.equal(f.employeeRows.size, 1); assert.equal(f.users.size, 5);
});

test('NIP transaction retries only write conflicts and stops after three attempts', async () => {
  let attempts = 0;
  const conflict = () => new prisma.Prisma.PrismaClientKnownRequestError('Synthetic conflict', { code: 'P2034', clientVersion: 'test' });
  const tx = { employeeNipSequence: { updateMany: async () => ({ count: 1 }), findUniqueOrThrow: async () => ({ lastValue: 7 }) } };
  const db = { $transaction: async callback => { if (++attempts < 3) throw conflict(); return callback(tx); } };
  assert.equal(await nipModule.withEmployeeNip(db, async (_, nip) => nip), 'EMP000000007');
  assert.equal(attempts, 3);
  attempts = 0;
  await assert.rejects(nipModule.withEmployeeNip({ $transaction: async () => { attempts++; throw conflict(); } }, async () => {}), error => error.getStatus() === 503);
  assert.equal(attempts, 3);
});
