import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { hrRegistrationFixture } from './helpers/hr-registration-fixture.mjs';
import { startHttpApp, request } from './helpers/http-app.mjs';
import eligibility from '../dist/apps/hr-service/src/modules/auth/login-eligibility.service.js';
import attendanceController from '../dist/apps/attendance-service/src/modules/attendances/attendances.controller.js';
import attendanceService from '../dist/apps/attendance-service/src/modules/attendances/attendances.service.js';
import windowController from '../dist/apps/attendance-service/src/modules/attendances/login-window.controller.js';
import windowService from '../dist/apps/attendance-service/src/modules/attendances/login-window.service.js';
import guard from '../dist/apps/attendance-service/src/common/guards/internal-service.guard.js';
import database from '../dist/apps/attendance-service/src/infrastructure/database/database.module.js';
import photosModule from '../dist/apps/attendance-service/src/infrastructure/photos/photo.module.js';
const password = 'Synthetic-existing-password-2026';
const profile = { fullName: 'HR Sintetis', department: 'HR', jobTitle: 'HRD', joinDate: '2026-01-01' };

test('HR portal is unlimited; employee portal gives the same HR account scoped attendance and cooldown', async t => {
  const previous = { key: process.env.INTERNAL_API_KEY, hr: process.env.HR_SERVICE_URL };
  process.env.INTERNAL_API_KEY = 'synthetic-portal-internal-key-at-least-32-bytes';
  t.after(() => { for (const [key, value] of [['INTERNAL_API_KEY', previous.key], ['HR_SERVICE_URL', previous.hr]]) {
    if (value === undefined) delete process.env[key]; else process.env[key] = value;
  } });
  const rows = [], photos = new Map();
  const db = { attendance: {
    findFirst: async ({ where }) => rows.filter(row => row.employeeId === where.employeeId).at(-1) ?? null,
    create: async ({ data }) => { const row = { id: rows.length + 1, ...data }; rows.push(row); return row; },
    findMany: async () => rows,
    findUnique: async ({ where }) => rows.find(row => row.id === where.id),
  } };
  const window = await startHttpApp({
    controllers: [windowController.LoginWindowController, attendanceController.AttendancesController],
    providers: [windowService.LoginWindowService, guard.InternalServiceGuard, attendanceService.AttendanceService,
      { provide: database.AttendanceDatabase, useValue: db },
      { provide: photosModule.PhotoStore, useValue: { put: async (key, bytes) => photos.set(key, bytes), remove: async key => photos.delete(key), get: async key => photos.get(key) } }],
  });
  t.after(() => window.app.close());
  const checker = new eligibility.LoginEligibilityService(); checker.attendance = window.url;
  const f = await hrRegistrationFixture(t, { eligibility: checker });
  process.env.HR_SERVICE_URL = f.hr;
  const oldUser = structuredClone(f.users.get(1));
  const login = (portal, email = 'existing1@example.test', secret = password, base = f.edge) => request(base, '/login', { method: 'POST', body: { email, password: secret, portal } });
  let hr;
  for (let i = 0; i < 12; i++) { hr = await login('hr'); assert.equal(hr.status, 201); }
  const hrToken = `Bearer ${hr.data.accessToken}`;
  assert.equal((await login('hr', 'existing3@example.test')).status, 403, 'employee cannot bypass cooldown by selecting HR portal');
  const initial = await login('employee');
  assert.equal(initial.status, 201); assert.equal(initial.data.role, 'EMPLOYEE'); assert.equal(initial.data.needsEmployeeProfile, true);
  const employeeToken = `Bearer ${initial.data.accessToken}`;
  assert.equal((await request(f.edge, '/employees', { token: employeeToken })).status, 403);
  assert.equal((await request(f.edge, '/me/employee-profile', { method: 'POST', token: hrToken, body: profile })).status, 403);
  for (const extra of [{ nip: 'EMP000000001' }, { userId: 3 }, { role: 'HR_ADMIN' }, { password: 'overwrite' }, { email: 'replace@example.test' }]) {
    assert.equal((await request(f.edge, '/me/employee-profile', { method: 'POST', token: employeeToken, body: { ...profile, ...extra } })).status, 400);
  }
  const own = await request(f.edge, '/me/employee-profile', { method: 'POST', token: employeeToken, body: profile });
  assert.equal(own.status, 201);
  assert.equal((await request(f.edge, '/me/employee-profile', { method: 'POST', token: `Bearer ${await f.jwt.signAsync({ sub: 3, portal: 'employee' })}`, body: profile })).status, 403, 'ordinary employees cannot attach/rewrite their profile');
  f.users.set(8, { ...oldUser, id: 8, email: 'another.hr@example.test' });
  const other = await request(f.edge, '/me/employee-profile', { method: 'POST', token: `Bearer ${await f.jwt.signAsync({ sub: 8, portal: 'employee' })}`, body: profile });
  assert.equal(other.status, 201); assert.notEqual(other.data.nip, own.data.nip);
  assert.match(own.data.nip, /^EMP[0-9]{9}$/);
  assert.equal((await request(f.edge, '/me/employee-profile', { method: 'POST', token: employeeToken, body: { ...profile, fullName: 'Overwrite' } })).status, 409);
  const { employee, ...unchanged } = f.users.get(1);
  const { employee: oldEmployee, ...expected } = oldUser;
  assert.deepEqual(unchanged, expected, 'self profile never changes existing credentials, role or status');
  assert.equal(oldEmployee, null); assert.equal(employee.id, own.data.id);
  assert.equal((await login('employee')).data.needsEmployeeProfile, undefined);
  const png = await sharp({ create: { width: 20, height: 20, channels: 3, background: 'white' } }).png().toBuffer();
  const form = () => { const body = new FormData(); body.append('photo', new Blob([png], { type: 'image/png' }), 'synthetic.png'); return body; };
  assert.equal((await request(window.url, '/attendances', { method: 'POST', token: hrToken, body: form() })).status, 403, 'HR session cannot submit around the employee login window');
  const submitted = await request(window.url, '/attendances', { method: 'POST', token: employeeToken, body: form() });
  assert.equal(submitted.status, 201); assert.equal(rows[0].employeeId, own.data.id);
  const blocked = await login('employee');
  assert.equal(blocked.status, 429); assert.equal(blocked.data.code, 'EMPLOYEE_LOGIN_COOLDOWN');
  assert.ok(Number(blocked.headers.get('retry-after')) > 86300);
  for (let i = 0; i < 12; i++) assert.equal((await login('hr')).status, 201, 'HR remains unrestricted after own attendance');
  for (let i = 0; i < 12; i++) assert.equal((await login('hr', 'existing1@example.test', 'Wrong-password')).status, 401, 'HR portal has no per-minute throttle as requested');
  assert.equal((await request(window.url, '/attendances', { token: hrToken })).status, 200);
  assert.equal((await request(window.url, '/attendances', { token: employeeToken })).status, 403);
  for (let i = 0; i < 5; i++) await login('employee');
  assert.equal((await login('employee')).status, 429, 'employee portal retains throttling');
  assert.equal((await login('hr')).status, 201, 'exhausting employee budget does not affect HR');
  assert.equal((await request(f.hr, '/internal/identity', { token: `Bearer ${await f.jwt.signAsync({ sub: 3, portal: 'hr' })}` })).status, 401);
  assert.equal((await request(f.hr, '/internal/identity', { token: `Bearer ${await f.jwt.signAsync({ sub: 1, portal: 'forged' })}` })).status, 401);
});

test('login portal validates at both boundaries and HR registration does not inherit login exemption', async t => {
  const f = await hrRegistrationFixture(t);
  for (const base of [f.hr, f.edge]) for (const portal of [null, 'admin', 42]) {
    assert.equal((await request(base, '/login', { method: 'POST', body: { email: 'existing1@example.test', password, portal } })).status, 400);
  }
  for (let i = 0; i < 6; i++) {
    const result = await request(f.hr, '/hr/register', { method: 'POST', body: { email: 'new@example.test', password, confirmPassword: password, portal: 'hr' } });
    assert.equal(result.status, i < 5 ? 400 : 429);
  }
});
