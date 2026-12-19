import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawnSync } from 'node:child_process';
import { PassThrough } from 'node:stream';
import { fileURLToPath } from 'node:url';
import 'reflect-metadata';
import provision from '../dist/apps/hr-service/src/modules/auth/hr-account-provisioning.service.js';
import terminal from '../dist/apps/hr-service/src/cli/terminal.js';
import passwords from '../dist/apps/hr-service/src/modules/auth/utils/password.js';
import prisma from '../dist/generated/hr/index.js';

const { HrAccountProvisioningService, HrProvisioningError } = provision;
const { readConfirmedPassword, parseAdminArguments } = terminal;
const { verifyPassword } = passwords;
const { Prisma } = prisma;
const email = 'new.hr@example.test';
const password = 'Synthetic HR password 2026!';
const hasCode = code => error => error instanceof HrProvisioningError && error.code === code;

function fixture(existing = null, createError) {
  const calls = [];
  const db = { user: {
    findUnique: async options => { calls.push(['find', options]); return existing; },
    create: async options => {
      calls.push(['create', options]);
      if (createError) throw createError;
      return { id: 9001, email: options.data.email, role: options.data.role, active: options.data.active };
    },
  } };
  return { service: new HrAccountProvisioningService(db), calls };
}

test('HR provisioning normalizes email, hashes the exact password, and creates only HR_ADMIN', async () => {
  const { service, calls } = fixture();
  const exactPassword = ` ${password} `;
  const result = await service.create({ email: '  NEW.HR@example.test  ', password: exactPassword });
  assert.deepEqual(result, { id: 9001, email, role: 'HR_ADMIN', active: true });
  const writes = calls.filter(([action]) => action === 'create');
  assert.equal(writes.length, 1);
  assert.deepEqual(Object.keys(writes[0][1].data).sort(), ['active', 'email', 'passwordHash', 'role']);
  assert.equal(await verifyPassword(exactPassword, writes[0][1].data.passwordHash), true);
  assert.equal(await verifyPassword(password, writes[0][1].data.passwordHash), false);
  assert.equal(JSON.stringify(result).includes('password'), false);
});

for (const existing of [
  { id: 1, role: 'HR_ADMIN', active: true },
  { id: 2, role: 'HR_ADMIN', active: false },
  { id: 3, role: 'EMPLOYEE', active: true },
  { id: 4, role: 'EMPLOYEE', active: false },
]) {
  test(`existing ${existing.role} active=${existing.active} is rejected without any write`, async () => {
    const snapshot = structuredClone(existing);
    const { service, calls } = fixture(Object.freeze(existing));
    await assert.rejects(service.create({ email, password }), hasCode('EMAIL_EXISTS'));
    assert.deepEqual(calls.map(([action]) => action), ['find']);
    assert.deepEqual(existing, snapshot);
  });
}

test('a concurrent unique email conflict is rejected without retrying or updating the existing account', async () => {
  const conflict = new Prisma.PrismaClientKnownRequestError('synthetic duplicate', { code: 'P2002', clientVersion: 'test' });
  const { service, calls } = fixture(null, conflict);
  await assert.rejects(service.create({ email, password }), hasCode('EMAIL_EXISTS'));
  assert.deepEqual(calls.map(([action]) => action), ['find', 'create']);
});

test('invalid input is rejected before database access and error messages contain no input values', async () => {
  for (const input of [
    { email: 'not-an-email', password },
    { email: `${'x'.repeat(140)}@example.test`, password },
    { email, password: 'short' },
    { email, password: 'x'.repeat(129) },
    { email, password: ' '.repeat(20) },
    { email, password: null },
  ]) {
    const { service, calls } = fixture();
    await assert.rejects(service.create(input), error => {
      assert(error instanceof HrProvisioningError);
      assert.equal(error.message.includes(input.email), false);
      if (typeof input.password === 'string' && input.password.trim()) assert.equal(error.message.includes(input.password), false);
      return true;
    });
    assert.deepEqual(calls, []);
  }
});

test('dry-run availability checks only read and also reject occupied email', async () => {
  const { service, calls } = fixture();
  assert.equal(await service.checkAvailable(' NEW.HR@example.test '), email);
  assert.deepEqual(calls.map(([action]) => action), ['find']);
  await assert.rejects(fixture({ id: 1 }).service.checkAvailable(email), hasCode('EMAIL_EXISTS'));
});

test('CLI accepts only email and dry-run options and never accepts a password argument', () => {
  assert.deepEqual(parseAdminArguments(['--dry-run', '--email', email]), { help: false, email, dryRun: true });
  for (const args of [[], ['--email'], ['--email', email, '--password', password], ['--email', email, '--role', 'HR_ADMIN'], ['--email', email, '--email', email]]) {
    assert.throws(() => parseAdminArguments(args), error => !error.message.includes(password));
  }
});

function fakeTerminal(answers) {
  const input = new PassThrough();
  const output = new PassThrough();
  input.isTTY = true;
  output.isTTY = true;
  const rawModes = [];
  input.setRawMode = enabled => { rawModes.push(enabled); return input; };
  let printed = '';
  let index = 0;
  output.on('data', chunk => {
    const text = chunk.toString();
    printed += text;
    if (text.includes('Password HR baru') || text.includes('Ulangi password')) {
      const answer = answers[index++];
      queueMicrotask(() => answer === null ? input.end() : input.write(answer));
    }
  });
  return { input, output, rawModes, printed: () => printed };
}

test('hidden terminal input confirms password without echo and restores terminal mode', async () => {
  const tty = fakeTerminal([`${password}\r`, `${password}\r`]);
  assert.equal(await readConfirmedPassword(tty.input, tty.output), password);
  assert.equal(tty.printed().includes(password), false);
  assert.equal(tty.rawModes.at(-1), false);
});

test('password mismatch, Ctrl+C, EOF, and noninteractive input fail closed', async () => {
  for (const answers of [[`${password}\r`, 'different-confirmation\r'], ['\x03'], [null]]) {
    const tty = fakeTerminal(answers);
    await assert.rejects(readConfirmedPassword(tty.input, tty.output));
    assert.equal(tty.printed().includes(password), false);
    assert.equal(tty.rawModes.at(-1), false);
  }
  await assert.rejects(readConfirmedPassword(new PassThrough(), new PassThrough()), /terminal interaktif/);
});

test('CLI help and rejected secret arguments never echo secrets or require a database', () => {
  const entry = fileURLToPath(new URL('../dist/apps/hr-service/src/cli/create-hr-admin.js', import.meta.url));
  const help = spawnSync(process.execPath, [entry, '--help'], { encoding: 'utf8' });
  assert.equal(help.status, 0, help.stderr);
  const rejected = spawnSync(process.execPath, [entry, '--email', email, '--password', password], { encoding: 'utf8' });
  assert.equal(rejected.status, 1);
  assert.equal(`${rejected.stdout}${rejected.stderr}`.includes(password), false);
});
