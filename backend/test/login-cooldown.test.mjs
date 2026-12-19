import test from 'node:test';
import assert from 'node:assert/strict';
import windowController from '../dist/apps/attendance-service/src/modules/attendances/login-window.controller.js';
import windowService from '../dist/apps/attendance-service/src/modules/attendances/login-window.service.js';
import windowGuard from '../dist/apps/attendance-service/src/common/guards/internal-service.guard.js';
import database from '../dist/apps/attendance-service/src/infrastructure/database/database.module.js';
import eligibilityModule from '../dist/apps/hr-service/src/modules/auth/login-eligibility.service.js';
import windowMath from '../dist/apps/attendance-service/src/modules/attendances/utils/login-window.js';
import { startHttpApp, request } from './helpers/http-app.mjs';
import { hrRegistrationFixture } from './helpers/hr-registration-fixture.mjs';

const key = 'isolated-internal-cooldown-test-secret-2026';
const password = 'Synthetic-existing-password-2026';
const day = 86_400_000;

test('24-hour login window includes Jakarta midnight, allows exact boundary and no attendance', () => {
  const submitted = new Date('2026-12-17T16:59:00Z');
  const retry = new Date(submitted.getTime() + day);
  assert.equal(windowMath.nextLoginAt(null, submitted), null);
  assert.equal(windowMath.nextLoginAt(submitted, new Date('2026-12-17T17:01:00Z')), retry.toISOString());
  assert.equal(windowMath.nextLoginAt(submitted, new Date(retry.getTime() - 1)), retry.toISOString());
  assert.equal(windowMath.nextLoginAt(submitted, retry), null);
  assert.equal(windowMath.nextLoginAt(submitted, new Date(retry.getTime() + 1)), null);
});

test('HTTP cooldown crosses HR → Attendance and Gateway without exposing internal endpoint', async t => {
  const original = process.env.INTERNAL_API_KEY;
  process.env.INTERNAL_API_KEY = key;
  t.after(() => { if (original === undefined) delete process.env.INTERNAL_API_KEY; else process.env.INTERNAL_API_KEY = original; });
  let submittedAt = new Date();
  let unavailable = false;
  let calls = 0;
  const db = { attendance: { findFirst: async query => {
    calls++;
    assert.deepEqual(query, { where: { employeeId: 3 }, orderBy: { submittedAt: 'desc' }, select: { submittedAt: true } });
    if (unavailable) throw new Error('Synthetic database outage');
    return submittedAt ? { submittedAt } : null;
  } } };
  const attendance = await startHttpApp({
    controllers: [windowController.LoginWindowController],
    providers: [windowService.LoginWindowService, windowGuard.InternalServiceGuard, { provide: database.AttendanceDatabase, useValue: db }],
  });
  t.after(() => attendance.app.close());
  const eligibility = new eligibilityModule.LoginEligibilityService();
  eligibility.attendance = attendance.url;
  const fixture = await hrRegistrationFixture(t, { eligibility });
  const login = (email, secret = password, base = fixture.edge) => request(base, '/login', { method: 'POST', body: { email, password: secret } });

  for (const headers of [{}, { 'x-internal-api-key': 'incorrect' }, { Authorization: 'Bearer synthetic-token' }]) {
    assert.equal((await request(attendance.url, '/internal/employees/3/login-window', { headers })).status, 401);
  }
  assert.equal((await request(attendance.url, '/internal/employees/0/login-window', { headers: { 'x-internal-api-key': key } })).status, 400);
  assert.equal((await request(fixture.edge, '/internal/employees/3/login-window', { headers: { 'x-internal-api-key': key } })).status, 404);
  assert.equal(calls, 0);

  assert.equal((await login('existing3@example.test', 'Incorrect-password-2026')).status, 401);
  assert.equal((await login('existing4@example.test')).status, 401);
  assert.equal(calls, 0, 'invalid credentials and inactive accounts reveal no attendance state');
  assert.equal((await login('existing1@example.test')).status, 201);
  assert.equal(calls, 0, 'HR bypasses Attendance dependency');

  const blocked = await login('existing3@example.test');
  assert.equal(blocked.status, 429);
  assert.equal(blocked.data.code, 'EMPLOYEE_LOGIN_COOLDOWN');
  assert.equal(blocked.data.retryAt, new Date(submittedAt.getTime() + day).toISOString());
  assert.ok(Number(blocked.headers.get('retry-after')) > 86_300);
  assert.equal(blocked.headers.get('cache-control'), 'no-store');
  assert.equal(blocked.data.accessToken, undefined);

  submittedAt = new Date(Date.now() - day - 1000);
  assert.equal((await login('existing3@example.test')).status, 201);
  submittedAt = null;
  assert.equal((await login('existing3@example.test')).status, 201);
  unavailable = true;
  assert.equal((await login('existing3@example.test')).status, 502, 'gateway preserves generic upstream failure contract');
  assert.equal((await login('existing1@example.test')).status, 201, 'HR still works during Attendance outage');
});

test('eligibility rejects invalid internal credentials and malformed upstream responses', async t => {
  const original = process.env.INTERNAL_API_KEY;
  process.env.INTERNAL_API_KEY = key;
  t.after(() => { if (original === undefined) delete process.env.INTERNAL_API_KEY; else process.env.INTERNAL_API_KEY = original; });
  const service = new eligibilityModule.LoginEligibilityService();
  for (const reply of [{ retryAt: 123 }, {}, { retryAt: 'invalid' }]) {
    t.mock.method(globalThis, 'fetch', async () => Response.json(reply));
    await assert.rejects(service.assertAllowed(3), error => error.getStatus() === 503);
    t.mock.restoreAll();
  }
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 401 }));
  await assert.rejects(service.assertAllowed(3), error => error.getStatus() === 503);
});
