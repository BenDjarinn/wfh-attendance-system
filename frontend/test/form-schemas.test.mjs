import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loginSchema, registrationSchema, photoSchema, MAX_PHOTO_BYTES } from '../packages/forms/src/schemas/forms.ts'
import { employeeSchema } from '../apps/hr/src/schemas/employee.schema.ts'

const valid = { nip: '001234', fullName: 'Élodie Wulan', department: 'IT', jobTitle: 'Engineer', phoneNumber: '', joinDate: '2024-02-29', email: 'synthetic@example.test', password: 'Synthetic-pass-2026', active: 'true' }
test('login accepts existing short passwords but rejects empty credentials', () => {
  assert.equal(loginSchema.parse({ email: ' synthetic@example.test ', password: 'old' }).password, 'old')
  assert.equal(loginSchema.safeParse({ email: 'invalid', password: '' }).success, false)
})
test('registration checks password length and confirmation at the matching field', () => {
  const result = registrationSchema.safeParse({ email: valid.email, password: valid.password, confirmPassword: 'different' })
  assert.equal(result.success, false)
  assert.deepEqual(result.error.issues[0].path, ['confirmPassword'])
  assert.equal(registrationSchema.safeParse({ email: valid.email, password: '            ', confirmPassword: '            ' }).success, false)
})
test('employee schema has no client NIP and preserves legacy department on other edits', () => {
  const { nip, ...input } = valid;
  assert.equal('nip' in employeeSchema(['IT'], true).parse({ ...input, nip: 'forged' }), false);
  const historical = { ...input, department: 'Legacy Division', password: '' };
  const edit = employeeSchema(['IT'], false, historical.department);
  assert.equal(edit.safeParse(historical).success, true);
  assert.equal(edit.safeParse({ ...historical, department: 'Not listed' }).success, false);
  assert.equal(employeeSchema(['IT'], true).safeParse(historical).success, false);
})

test('employee field errors cover dates, status, whitespace, names, phone and email', () => {
  const schema = employeeSchema(['IT'], false)
  for (const [key, value] of Object.entries({ joinDate: '2025-02-29', active: 'admin', fullName: '123', jobTitle: ' ', phoneNumber: '+62 abc', email: 'bad' })) {
    const result = schema.safeParse({ ...valid, [key]: value })
    assert.equal(result.success, false, key)
    assert(result.error.issues.some(issue => issue.path[0] === key), key)
  }
})
test('photo schema accepts PNG/JPEG/WebP and exact 5 MiB; rejects missing, empty, unsupported and oversized', () => {
  for (const type of ['image/png', 'image/jpeg', 'image/webp']) {
    assert.equal(photoSchema.safeParse(new File(['synthetic'], 'test', { type })).success, true)
  }
  assert.equal(photoSchema.safeParse(new File([new Uint8Array(MAX_PHOTO_BYTES)], 'limit.png', { type: 'image/png' })).success, true)
  for (const file of [null, new File([], 'empty.png', { type: 'image/png' }), new File(['x'], 'fake.gif', { type: 'image/gif' }), new File([new Uint8Array(MAX_PHOTO_BYTES + 1)], 'large.webp', { type: 'image/webp' })]) {
    assert.equal(photoSchema.safeParse(file).success, false)
  }
})
