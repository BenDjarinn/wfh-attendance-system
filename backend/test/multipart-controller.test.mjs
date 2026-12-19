import assert from 'node:assert/strict';
import { test } from 'node:test';
import { request } from './helpers/http-app.mjs';
import { securityFixture, photoForm, png, jpeg, webp } from './helpers/security-fixture.mjs';
import limits from '../dist/libs/contracts/photo-upload.js';

const { MAX_PHOTO_BYTES } = limits;

test('real Gateway and Attendance multipart controllers enforce parser limits before writing', async t => {
  const f = await securityFixture(t);
  const cases = [
    { name: 'missing photo', body: () => new FormData(), status: 400 },
    { name: 'empty photo', body: () => photoForm(Buffer.alloc(0)), status: 400 },
    { name: 'wrong file field', body: () => photoForm(png, 'avatar'), status: 400 },
    { name: 'two photos', body: () => { const body = photoForm(); body.append('photo', new Blob([png]), 'second.png'); return body; }, status: 400 },
    { name: 'forged employee_id field', body: () => { const body = photoForm(); body.append('employee_id', '999'); return body; }, status: 400 },
    { name: 'extra text field', body: () => { const body = photoForm(); body.append('note', 'synthetic'); return body; }, status: 400 },
    { name: 'fake image MIME', body: () => photoForm(Buffer.from('not an image')), status: 400 },
    { name: 'truncated PNG', body: () => photoForm(png.subarray(0, 12)), status: 400 },
    { name: 'truncated WebP', body: () => photoForm(webp.subarray(0, 16), 'photo', 'image/webp'), status: 400 },
    { name: 'forged WebP MIME', body: () => photoForm(Buffer.from('not an image'), 'photo', 'image/webp'), status: 400 },
    { name: '5 MiB plus one byte', body: () => photoForm(Buffer.alloc(MAX_PHOTO_BYTES + 1)), status: 413 },
    { name: '5 MiB plus two bytes', body: () => photoForm(Buffer.alloc(MAX_PHOTO_BYTES + 2)), status: 413 },
    { name: 'JSON cannot replace multipart photo', body: () => ({ employee_id: 999, photo: 'fake' }), status: 400 },
    { name: 'missing multipart boundary', body: () => 'invalid', headers: { 'Content-Type': 'multipart/form-data' }, status: 400 },
    { name: 'incomplete multipart body', body: () => '--synthetic\r\nContent-Disposition: form-data; name="photo"; filename="synthetic.png"\r\nContent-Type: image/png\r\n\r\ntruncated', headers: { 'Content-Type': 'multipart/form-data; boundary=synthetic' }, status: 400 },
  ];
  for (const entry of cases) {
    await t.test(entry.name, async () => {
      for (const base of [f.edge, f.attendance]) {
        f.reset();
        const response = await request(base, '/attendances', { method: 'POST', token: f.tokens.employee, body: entry.body(), headers: entry.headers });
        assert.equal(response.status, entry.status);
        assert.deepEqual(f.events, [], 'rejected upload must not store files or touch attendance records');
      }
    });
  }
});

test('valid multipart photos, including exactly 5 MiB, retain token identity and server timestamp', async t => {
  const f = await securityFixture(t);
  for (const [name, bytes, declaredType, storedType] of [
    ['PNG', png, 'image/png', 'image/png'],
    ['JPEG with misleading MIME', jpeg, 'image/png', 'image/jpeg'],
    ['WebP', webp, 'image/webp', 'image/webp'],
    ['WebP with misleading MIME', webp, 'image/jpeg', 'image/webp'],
    ['exactly 5 MiB', Buffer.concat([png, Buffer.alloc(MAX_PHOTO_BYTES - png.length)]), 'image/png', 'image/png'],
  ]) {
    await t.test(name, async () => {
      for (const base of [f.edge, f.attendance]) {
        f.reset();
        const before = Date.now();
        const response = await request(base, '/attendances', { method: 'POST', token: f.tokens.employee, body: photoForm(bytes, 'photo', declaredType, '../../synthetic-client-name.png') });
        assert.equal(response.status, 201);
        assert.equal(response.data.employeeId, 42);
        assert(+new Date(response.data.submittedAt) >= before && +new Date(response.data.submittedAt) <= Date.now());
        assert.deepEqual(f.events.map(([event]) => event), ['photos.put', 'attendances.create']);
        const data = f.events[1][1];
        assert.equal(data.photoType, storedType);
        assert.match(data.photoKey, /^[0-9a-f-]{36}$/);
        assert.equal(f.photos.get(data.photoKey).length, bytes.length);
        if (storedType === 'image/webp') {
          const photo = await fetch(`${base}/attendances/${response.data.id}/photo`, { headers: { Authorization: f.tokens.hr } });
          assert.equal(photo.status, 200);
          assert.equal(photo.headers.get('content-type'), 'image/webp');
          assert.deepEqual(Buffer.from(await photo.arrayBuffer()), bytes);
        }
      }
    });
  }
});

test('HTTP duplicate attendance returns 409 and removes only the newly uploaded photo', async t => {
  const f = await securityFixture(t);
  for (const base of [f.edge, f.attendance]) {
    f.reset();
    const first = await request(base, '/attendances', { method: 'POST', token: f.tokens.employee, body: photoForm() });
    assert.equal(first.status, 201);
    const firstKey = f.events[0][1];
    f.events.length = 0;
    const duplicate = await request(base, '/attendances', { method: 'POST', token: f.tokens.employee, body: photoForm() });
    assert.equal(duplicate.status, 409);
    assert.deepEqual(f.events.map(([event]) => event), ['photos.put', 'attendances.create', 'photos.remove']);
    assert(f.photos.has(firstKey));
    assert.equal(f.photos.has(f.events[0][1]), false);
  }
});
