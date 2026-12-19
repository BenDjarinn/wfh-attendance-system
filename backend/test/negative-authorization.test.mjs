import assert from 'node:assert/strict';
import { test } from 'node:test';
import { request } from './helpers/http-app.mjs';
import { securityFixture, photoForm } from './helpers/security-fixture.mjs';

const employeeProfile = { email: 'synthetic@example.test', password: 'Synthetic-password-2026', fullName: 'Synthetic Employee', department: 'QA', jobTitle: 'Tester', joinDate: '2026-01-01' };
const routes = [
  { owner: 'hr', path: '/departments' },
  { owner: 'hr', path: '/employees' },
  { owner: 'hr', path: '/employees', method: 'POST', body: () => employeeProfile },
  { owner: 'hr', path: '/employees/42', method: 'PATCH', body: () => ({ fullName: 'Synthetic Edit' }) },
  { owner: 'hr', path: '/employees/42', method: 'PATCH', body: () => ({ email: 'changed@example.test' }) },
  { owner: 'attendance', path: '/attendances' },
  { owner: 'attendance', path: '/attendances/1/photo' },
  { owner: 'attendance', path: '/attendances', method: 'POST', body: () => photoForm() },
];

test('protected HTTP routes reject invalid identity at Gateway and owning services without resource access', async t => {
  const f = await securityFixture(t);
  for (const name of ['missing', 'malformed', 'expired', 'forged', 'wrongAlgorithm', 'unknown', 'invalidSubject', 'stringSubject', 'inactiveEmployee', 'inactiveHr', 'orphanEmployee']) {
    await t.test(name, async () => {
      for (const route of routes) {
        for (const base of [f.edge, f[route.owner]]) {
          f.reset();
          const response = await request(base, route.path, { token: f.tokens[name], method: route.method, body: route.body?.() });
          assert.equal(response.status, 401, `${name}: ${route.method ?? 'GET'} ${route.path}`);
          assert.deepEqual(f.events, [], 'unauthorized request must not read/write employee, attendance, or photo resources');
        }
      }
    });
  }
});

test('employees cannot access HR resources and HR cannot submit attendance', async t => {
  const f = await securityFixture(t);
  for (const route of routes) {
    const token = route.method === 'POST' && route.path === '/attendances' ? f.tokens.hr : f.tokens.employee;
    for (const base of [f.edge, f[route.owner]]) {
      f.reset();
      const response = await request(base, route.path, { token, method: route.method, body: route.body?.() });
      assert.equal(response.status, 403, `${route.method ?? 'GET'} ${route.path}`);
      assert.deepEqual(f.events, []);
    }
  }
});

test('a previously signed token stops working immediately after account deactivation', async t => {
  const f = await securityFixture(t);
  assert.equal((await request(f.edge, '/attendances', { token: f.tokens.hr })).status, 200);
  f.users.get(1).active = false;
  f.reset();
  assert.equal((await request(f.edge, '/attendances', { token: f.tokens.hr })).status, 401);
  assert.deepEqual(f.events, []);
});

test('role and employee identity are read from current account state, never from a claimed JWT role', async t => {
  const f = await securityFixture(t);
  // Even signed, stale/extra claims cannot replace the current account's role or employee ID.
  assert.equal((await request(f.hr, '/employees', { token: f.tokens.claimedHr })).status, 403);
  assert.equal((await request(f.edge, '/attendances', { token: f.tokens.claimedEmployee, method: 'POST', body: photoForm() })).status, 403);
  const first = await request(f.edge, '/attendances', { token: f.tokens.claimedHr, method: 'POST', body: photoForm() });
  assert.equal(first.status, 201);
  assert.equal(first.data.employeeId, 42);
  f.reset();
  const second = await request(f.edge, '/attendances', { token: f.tokens.otherEmployee, method: 'POST', body: photoForm() });
  assert.equal(second.status, 201);
  assert.equal(second.data.employeeId, 77);
});

test('HR cannot modify/delete attendance and generic registration remains unavailable', async t => {
  const f = await securityFixture(t);
  for (const base of [f.edge, f.attendance]) {
    for (const method of ['PATCH', 'DELETE']) {
      assert.equal((await request(base, '/attendances/1', { method, token: f.tokens.hr, ...(method === 'PATCH' ? { body: {} } : {}) })).status, 404);
    }
  }
  for (const base of [f.edge, f.hr]) {
    assert.equal((await request(base, '/register', { method: 'POST', body: {} })).status, 404);
  }
  assert.deepEqual(f.events, []);
});

test('positive controls allow HR reads and private photo access while private keys stay out of history', async t => {
  const f = await securityFixture(t);
  assert.equal((await request(f.edge, '/employees', { token: f.tokens.hr })).status, 200);
  const history = await request(f.edge, '/attendances', { token: f.tokens.hr });
  assert.equal(history.status, 200);
  assert.equal('photoKey' in history.data.items[0], false);
  const photo = await request(f.edge, '/attendances/1/photo', { token: f.tokens.hr });
  assert.equal(photo.status, 200);
  assert.equal(photo.headers.get('content-type'), 'image/png');
  assert.equal(photo.headers.get('cache-control'), 'no-store');
});

test('HR employee endpoints reject role promotion, password changes and invalid NIP before any write', async t => {
  const f = await securityFixture(t);
  for (const base of [f.edge, f.hr]) {
    f.reset();
    assert.equal((await request(base, '/employees', { token: f.tokens.hr, method: 'POST', body: { ...employeeProfile, role: 'HR_ADMIN' } })).status, 400);
    for (const body of [{ role: 'HR_ADMIN' }, { nip: 'REPLACED' }, { password: 'Synthetic-new-password' }, { user: { role: 'HR_ADMIN' } }]) {
      assert.equal((await request(base, '/employees/42', { token: f.tokens.hr, method: 'PATCH', body })).status, 400);
    }
    assert.deepEqual(f.events, []);
  }
});
