import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hrRegistrationFixture } from './helpers/hr-registration-fixture.mjs';
import { request } from './helpers/http-app.mjs';

const profile = { fullName: 'Karyawan Sintetis', department: 'IT', jobTitle: 'Software Engineer', phoneNumber: '+6281234567890', joinDate: '2026-12-18', email: 'employee.validation@example.test', password: 'Synthetic-validation-password-2026' };
const post = body => ({ method: 'POST', body });
const hrToken = fixture => `Bearer ${fixture.jwt.sign({ sub: 1 })}`;

test('department catalog comes from HR through Gateway and requires an active HR account', async t => {
  const f = await hrRegistrationFixture(t);
  for (const base of [f.edge, f.hr]) {
    assert.deepEqual((await request(base, '/departments', { token: hrToken(f) })).data, { items: ['HR', 'IT', 'Finance', 'Operations', 'Sales', 'Marketing', 'QA'] });
    assert.equal((await request(base, '/departments')).status, 401);
    assert.equal((await request(base, '/departments', { token: `Bearer ${f.jwt.sign({ sub: 2 })}` })).status, 401);
    assert.equal((await request(base, '/departments', { token: `Bearer ${f.jwt.sign({ sub: 3 })}` })).status, 403);
  }
  assert.deepEqual(f.writes, []);
});

for (const [name, change] of [
  ['alphanumeric NIP', { nip: 'EMP-001' }],
  ['NIP spaces', { nip: '001 234' }],
  ['short NIP', { nip: '12' }],
  ['long NIP', { nip: '1'.repeat(31) }],
  ['numeric NIP type', { nip: 123456 }],
  ['blank name', { fullName: '   ' }],
  ['numeric name', { fullName: '12345' }],
  ['long name', { fullName: 'A'.repeat(151) }],
  ['unknown department', { department: 'Unlisted Division' }],
  ['empty department', { department: '' }],
  ['blank job title', { jobTitle: '  ' }],
  ['control characters in job title', { jobTitle: 'QA\nTester' }],
  ['long job title', { jobTitle: 'x'.repeat(101) }],
  ['alphabetic phone', { phoneNumber: 'not-a-phone' }],
  ['short phone', { phoneNumber: '1234567' }],
  ['long phone', { phoneNumber: '1'.repeat(16) }],
  ['punctuated phone', { phoneNumber: '+62 812-3456' }],
  ['empty phone string', { phoneNumber: '' }],
  ['nonexistent date', { joinDate: '2026-02-30' }],
  ['invalid leap day', { joinDate: '2025-02-29' }],
  ['year zero', { joinDate: '0000-01-01' }],
  ['datetime instead of date', { joinDate: '2026-12-18T00:00:00Z' }],
  ['invalid email', { email: 'invalid-email' }],
  ['short password', { password: 'short' }],
  ['blank password', { password: ' '.repeat(12) }],
]) {
  test(`employee creation rejects ${name} through Gateway and directly at HR without writes`, async t => {
    const f = await hrRegistrationFixture(t);
    for (const base of [f.edge, f.hr]) {
      const response = await request(base, '/employees', { ...post({ ...profile, ...change }), token: hrToken(f) });
      assert.equal(response.status, 400);
      assert.equal(response.bytes.toString().includes(profile.password), false);
    }
    assert.deepEqual(f.writes, []);
    assert.equal(f.users.size, 4);
  });
}

test('updates enforce name, department, job, phone, calendar date and boolean status at both HTTP boundaries', async t => {
  const f = await hrRegistrationFixture(t);
  const created = await request(f.edge, '/employees', { ...post(profile), token: hrToken(f) });
  assert.equal(created.status, 201);
  const before = structuredClone([...f.employeeRows.values()]);
  for (const base of [f.edge, f.hr]) {
    for (const body of [{ fullName: ' ' }, { fullName: '123' }, { department: 'Other' }, { department: null }, { jobTitle: ' ' }, { phoneNumber: 'abc' }, { phoneNumber: '' }, { joinDate: '2026-02-30' }, { joinDate: '0000-01-01' }, { active: 'false' }, { active: null }]) {
      assert.equal((await request(base, `/employees/${created.data.id}`, { method: 'PATCH', token: hrToken(f), body })).status, 400);
    }
  }
  assert.deepEqual([...f.employeeRows.values()], before);
  assert.equal(f.writes.length, 1);
});

test('automatic NIP, Unicode names and phone omission/null are supported', async t => {
  const f = await hrRegistrationFixture(t);
  const created = await request(f.edge, '/employees', { ...post({ ...profile, fullName: 'Élodie O’Connor', phoneNumber: undefined, joinDate: '2024-02-29' }), token: hrToken(f) });
  assert.equal(created.status, 201);
  assert.equal(created.data.nip, 'EMP000000001');
  assert.equal(created.data.fullName, 'Élodie O’Connor');
  const edited = await request(f.edge, `/employees/${created.data.id}`, { method: 'PATCH', token: hrToken(f), body: { department: 'Finance', phoneNumber: null, active: false } });
  assert.equal(edited.status, 200);
  assert.equal(edited.data.department, 'Finance');
  assert.equal(edited.data.phoneNumber, null);
  assert.equal(edited.data.user.active, false);
});

test('duplicate email conflicts and editing preserves legacy NIP and department', async t => {
  const f = await hrRegistrationFixture(t);
  const created = await request(f.edge, '/employees', { ...post(profile), token: hrToken(f) });
  assert.equal(created.status, 201);
  assert.equal((await request(f.edge, '/employees', { ...post(profile), token: hrToken(f) })).status, 409);
  Object.assign(f.employeeRows.get(created.data.id), { department: 'Legacy Division', nip: 'LEGACY-001' });
  const edited = await request(f.edge, `/employees/${created.data.id}`, { method: 'PATCH', token: hrToken(f), body: { jobTitle: 'Senior Engineer' } });
  assert.equal(edited.status, 200);
  assert.equal(edited.data.nip, 'LEGACY-001');
  assert.equal(edited.data.department, 'Legacy Division');
});

test('email edits keep automatic NIP, account id and password; new email can login', async t => {
  const f = await hrRegistrationFixture(t);
  const created = await request(f.edge, '/employees', { ...post(profile), token: hrToken(f) });
  const account = [...f.users.values()].find(user => user.employee?.id === created.data.id);
  const originalHash = account.passwordHash;
  for (const [index, base] of [f.edge, f.hr].entries()) {
    const oldEmail = account.email, email = `updated${index}@example.test`;
    const result = await request(base, `/employees/${created.data.id}`, { method: 'PATCH', token: hrToken(f), body: { email: email.toUpperCase() } });
    assert.equal(result.status, 200); assert.equal(result.data.nip, created.data.nip);
    assert.equal(result.data.user.email, email); assert.equal(account.passwordHash, originalHash);
    assert.equal((await request(f.edge, '/login', post({ email: oldEmail, password: profile.password }))).status, 401);
    const login = await request(f.edge, '/login', post({ email, password: profile.password }));
    assert.equal(login.status, 201); assert.equal(f.jwt.verify(login.data.accessToken).sub, account.id);
  }
});

test('email conflicts reject the entire edit without partial changes', async t => {
  const f = await hrRegistrationFixture(t);
  const created = await request(f.edge, '/employees', { ...post(profile), token: hrToken(f) });
  const originalRows = structuredClone([...f.employeeRows.values()]);
  const originalUsers = structuredClone([...f.users.values()]);
  for (const base of [f.edge, f.hr]) for (const email of ['existing1@example.test', 'existing4@example.test']) {
    assert.equal((await request(base, `/employees/${created.data.id}`, { method: 'PATCH', token: hrToken(f), body: { email, fullName: 'Changed Name', active: false } })).status, 409);
    assert.deepEqual([...f.employeeRows.values()], originalRows); assert.deepEqual([...f.users.values()], originalUsers);
  }
});

test('manual NIP is rejected on create/update at both HTTP boundaries; missing employee remains 404', async t => {
  const f = await hrRegistrationFixture(t);
  const created = await request(f.edge, '/employees', { ...post(profile), token: hrToken(f) });
  for (const base of [f.edge, f.hr]) {
    for (const nip of ['EMP000000002', '123', '', null, 12345, 'LEGACY-001']) {
      assert.equal((await request(base, '/employees', { ...post({ ...profile, nip }), token: hrToken(f) })).status, 400);
      assert.equal((await request(base, `/employees/${created.data.id}`, { method: 'PATCH', token: hrToken(f), body: { nip } })).status, 400);
    }
    assert.equal((await request(base, '/employees/99999', { method: 'PATCH', token: hrToken(f), body: { email: 'new@example.test' } })).status, 404);
  }
  assert.equal(f.writes.length, 1);
});
