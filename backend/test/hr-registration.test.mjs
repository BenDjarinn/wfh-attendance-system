import assert from 'node:assert/strict';
import { test } from 'node:test';
import prisma from '../dist/generated/hr/index.js';
import passwords from '../dist/apps/hr-service/src/modules/auth/utils/password.js';
import { hrRegistrationFixture } from './helpers/hr-registration-fixture.mjs';
import { request } from './helpers/http-app.mjs';

const password = 'Synthetic-registration-password-2026';
const input = { email: 'new.hr@example.test', password, confirmPassword: password };
const post = body => ({ method: 'POST', body });
const employee = { email: 'new.employee@example.test', password, fullName: 'Karyawan Sintetis', department: 'QA', jobTitle: 'Tester', joinDate: '2026-01-01' };

test('public HR registration hashes the exact password and allows login, employee creation/update and employee login', async t => {
  const f = await hrRegistrationFixture(t);
  const oldAccounts = structuredClone([...f.users.values()]);
  const exactPassword = ` ${password} `;
  const registered = await request(f.edge, '/hr/register', post({ ...input, email: 'NEW.HR@EXAMPLE.TEST', password: exactPassword, confirmPassword: exactPassword }));
  assert.equal(registered.status, 201);
  assert.deepEqual(registered.data, { id: 100, email: input.email, role: 'HR_ADMIN', active: true });
  assert.equal(registered.headers.get('cache-control'), 'no-store');
  const account = f.users.get(100);
  assert.equal(await passwords.verifyPassword(exactPassword, account.passwordHash), true);
  assert.equal(await passwords.verifyPassword(password, account.passwordHash), false);
  const login = await request(f.edge, '/login', post({ email: input.email, password: exactPassword }));
  assert.equal(login.status, 201);
  assert.equal(login.data.role, 'HR_ADMIN');
  const token = `Bearer ${login.data.accessToken}`;
  const created = await request(f.edge, '/employees', { ...post(employee), token });
  assert.equal(created.status, 201);
  const edited = await request(f.edge, `/employees/${created.data.id}`, { method: 'PATCH', token, body: { fullName: 'Karyawan Sintetis Diubah' } });
  assert.equal(edited.status, 200);
  assert.equal(edited.data.fullName, 'Karyawan Sintetis Diubah');
  const employeeLogin = await request(f.edge, '/login', post({ email: employee.email, password }));
  assert.equal(employeeLogin.status, 201);
  assert.equal(employeeLogin.data.role, 'EMPLOYEE');
  assert.equal((await request(f.edge, '/employees', { token: `Bearer ${employeeLogin.data.accessToken}` })).status, 403);
  assert.deepEqual([...f.users.values()].slice(0, 4), oldAccounts);
  assert.deepEqual(f.writes.map(write => write.kind), ['hr', 'employee', 'edit']);
});

test('registered HR/employee emails, active or inactive, cannot be overwritten, reactivated or promoted', async t => {
  const f = await hrRegistrationFixture(t);
  const snapshot = structuredClone([...f.users.values()]);
  for (const base of [f.edge, f.hr]) {
    for (let index = 1; index <= 4; index++) {
      const response = await request(base, '/hr/register', post({ ...input, email: `EXISTING${index}@EXAMPLE.TEST` }));
      assert.equal(response.status, 409);
      assert.equal(response.bytes.includes(Buffer.from(password)), false);
    }
  }
  assert.deepEqual([...f.users.values()], snapshot);
  assert.deepEqual(f.writes, []);
});

for (const [name, change] of [
  ['password mismatch', { confirmPassword: 'Different-synthetic-password' }],
  ['missing confirmation', { confirmPassword: undefined }],
  ['short password', { password: 'short', confirmPassword: 'short' }],
  ['long password', { password: 'x'.repeat(129), confirmPassword: 'x'.repeat(129) }],
  ['whitespace password', { password: ' '.repeat(12), confirmPassword: ' '.repeat(12) }],
  ['invalid email', { email: 'invalid' }],
  ['client role', { role: 'EMPLOYEE' }],
  ['client status', { active: false }],
  ['client account id', { id: 1 }],
]) {
  test(`registration rejects ${name} at Gateway and HR before any account write`, async t => {
    const f = await hrRegistrationFixture(t);
    for (const base of [f.edge, f.hr]) {
      assert.equal((await request(base, '/hr/register', post({ ...input, ...change }))).status, 400);
    }
    assert.equal(f.users.size, 4);
    assert.deepEqual(f.writes, []);
  });
}

test('concurrent same-email registrations create exactly one account and return conflicts for the rest', async t => {
  const f = await hrRegistrationFixture(t);
  const responses = await Promise.all(Array.from({ length: 5 }, () => request(f.edge, '/hr/register', post(input))));
  assert.equal(responses.filter(response => response.status === 201).length, 1);
  assert.equal(responses.filter(response => response.status === 409).length, 4);
  assert.equal(f.writes.length, 1);
});

test('database unique constraint errors map to conflict and unexpected errors do not expose account data', async t => {
  for (const [error, status] of [
    [new prisma.Prisma.PrismaClientKnownRequestError('Synthetic duplicate', { code: 'P2002', clientVersion: 'test' }), 409],
    [new Error(`Synthetic private database error ${password}`), 500],
  ]) {
    const f = await hrRegistrationFixture(t, { createError: error });
    for (const base of [f.edge, f.hr]) {
      const response = await request(base, '/hr/register', post(input));
      assert.equal(response.status, base === f.edge && status === 500 ? 502 : status);
      assert.equal(response.bytes.toString().includes(password), false);
      assert.equal(response.bytes.toString().includes('Synthetic private'), false);
    }
    assert.deepEqual(f.writes, []);
  }
});

test('registration has per-email and per-IP rate limits with Retry-After, independently of login', async t => {
  const f = await hrRegistrationFixture(t);
  for (let index = 0; index < 5; index++) {
    assert.equal((await request(f.edge, '/hr/register', post({ ...input, email: 'existing1@example.test' }))).status, 409);
  }
  const blocked = await request(f.edge, '/hr/register', post({ ...input, email: 'EXISTING1@example.test' }));
  assert.equal(blocked.status, 429);
  assert(Number(blocked.headers.get('retry-after')) > 0);
  assert.equal((await request(f.hr, '/hr/register', post({ ...input, email: 'existing1@example.test' }))).status, 429);
  for (let index = 0; index < 4; index++) {
    assert.equal((await request(f.edge, '/hr/register', post({ ...input, email: `invalid${index}` }))).status, 400);
  }
  const ipBlocked = await request(f.edge, '/hr/register', { ...post(input), headers: { 'X-Forwarded-For': '192.0.2.80' } });
  assert.equal(ipBlocked.status, 429);
  assert(Number(ipBlocked.headers.get('retry-after')) > 0);
  assert.equal((await request(f.edge, '/login', post({ email: 'existing1@example.test', password: 'Synthetic-existing-password-2026' }))).status, 201);
  assert.deepEqual(f.writes, []);
});
