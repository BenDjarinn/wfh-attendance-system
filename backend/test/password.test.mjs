import assert from 'node:assert/strict';
import test from 'node:test';
import { hashPassword, verifyPassword } from '../apps/hr-service/src/modules/auth/utils/password.ts';

test('passwords round-trip with distinct salts', async () => {
  const password = 'synthetic-test-password';
  const first = await hashPassword(password);
  const second = await hashPassword(password);
  assert.notEqual(first, second);
  assert.equal(await verifyPassword(password, first), true);
  assert.equal(await verifyPassword('incorrect', first), false);
});

test('invalid stored hashes are rejected', async () => {
  assert.equal(await verifyPassword('synthetic', 'invalid'), false);
});
