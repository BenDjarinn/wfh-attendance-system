import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readStoredSession, writeStoredSession, clearStoredSession, sessionStorageKey, sessionExpiresAt } from '../packages/auth-ui/src/utils/session-storage.ts'

const token = (portal, expires = Math.floor(Date.now() / 1000) + 900) => `e30.${Buffer.from(JSON.stringify({ sub: 1, portal, exp: expires })).toString('base64url')}.synthetic-signature`
function storageFixture(t) {
  const values = new Map()
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window')
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { sessionStorage: {
    getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key),
  } } })
  t.after(() => { if (previous) Object.defineProperty(globalThis, 'window', previous); else delete globalThis.window })
  return values
}

test('portal sessions persist only whitelisted session fields and logout clears only its own key', t => {
  const values = storageFixture(t)
  const hr = { role: 'HR_ADMIN', accessToken: token('hr') }
  const employee = { role: 'EMPLOYEE', accessToken: token('employee'), needsEmployeeProfile: true, attendanceStatus: 'recorded' }
  writeStoredSession('hr', { ...hr, password: 'never-store', id: {} })
  writeStoredSession('employee', employee)
  assert.deepEqual(readStoredSession('hr'), hr)
  assert.deepEqual(readStoredSession('employee'), employee)
  assert.equal(values.get(sessionStorageKey('hr')).includes('never-store'), false)
  assert.equal('id' in JSON.parse(values.get(sessionStorageKey('hr'))), false)
  values.set('unrelated', 'keep')
  clearStoredSession('hr')
  assert.equal(readStoredSession('hr'), null)
  assert.deepEqual(readStoredSession('employee'), employee)
  assert.equal(values.get('unrelated'), 'keep')
})

test('corrupt, expired, wrong-role and cross-portal cache values are discarded', t => {
  const values = storageFixture(t)
  const valid = { version: 1, portal: 'hr', role: 'HR_ADMIN', accessToken: token('hr') }
  values.set(sessionStorageKey('hr'), JSON.stringify({ ...valid, attendanceStatus: 'recorded' }))
  assert.equal(readStoredSession('hr'), null, 'HR portal must not restore employee attendance state')
  values.set(sessionStorageKey('employee'), JSON.stringify({ version: 1, portal: 'employee', role: 'EMPLOYEE', accessToken: token('employee'), attendanceStatus: 'arbitrary' }))
  assert.equal(readStoredSession('employee'), null, 'invalid attendance outcome must be discarded')
  for (const invalid of ['bad-json', null, {}, { ...valid, version: 2 }, { ...valid, role: 'EMPLOYEE' }, { ...valid, portal: 'employee' }, { ...valid, accessToken: token('employee') }, { ...valid, accessToken: token('hr', 1) }, { ...valid, accessToken: 'invalid' }, { ...valid, needsEmployeeProfile: 'true' }]) {
    values.set(sessionStorageKey('hr'), typeof invalid === 'string' ? invalid : JSON.stringify(invalid))
    assert.equal(readStoredSession('hr'), null)
    assert.equal(values.has(sessionStorageKey('hr')), false)
  }
})

test('expiry boundary and completed profile survive restoration without extending token lifetime', t => {
  storageFixture(t)
  t.mock.method(Date, 'now', () => 100000)
  const session = { role: 'EMPLOYEE', accessToken: token('employee', 101), needsEmployeeProfile: false, attendanceStatus: 'already-recorded' }
  writeStoredSession('employee', session)
  assert.equal(sessionExpiresAt(session.accessToken, 'employee'), 101000)
  assert.deepEqual(readStoredSession('employee'), session)
  t.mock.method(Date, 'now', () => 101000)
  assert.equal(readStoredSession('employee'), null)
})

test('storage access denied falls back safely and does not throw during login/logout', t => {
  storageFixture(t)
  Object.defineProperty(window, 'sessionStorage', { get() { throw new Error('Storage blocked') } })
  assert.equal(readStoredSession('hr'), null)
  assert.doesNotThrow(() => writeStoredSession('hr', { role: 'HR_ADMIN', accessToken: token('hr') }))
  assert.doesNotThrow(() => clearStoredSession('hr'))
})
