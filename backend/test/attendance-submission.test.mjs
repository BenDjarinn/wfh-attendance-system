import assert from 'node:assert/strict';
import { test } from 'node:test';
import 'reflect-metadata';
import sharp from 'sharp';
import attendance from '../dist/apps/attendance-service/src/modules/attendances/attendances.service.js';
import prisma from '../dist/generated/attendance/index.js';

const { AttendanceService } = attendance;
const { Prisma } = prisma;
const png = await sharp({ create: { width: 2, height: 2, channels: 3, background: 'white' } }).png().toBuffer();

function fixture(createError, cleanupError) {
  const events = [];
  const service = new AttendanceService({ attendance: { create: async ({ data }) => {
    events.push(['create', data.photoKey]);
    if (createError) throw createError;
    return { employeeId: data.employeeId };
  } } }, {
    put: async (key) => { events.push(['put', key]); },
    remove: async (key) => {
      events.push(['remove', key]);
      if (cleanupError) throw cleanupError;
    },
  });
  service.authorize = async () => ({ employeeId: 42 });
  service.logger.error = () => {};
  return { events, submit: (buffer) => service.submit('Bearer test', { buffer }) };
}

test('a valid photo is stored before the attendance record', async () => {
  const { submit, events } = fixture();
  assert.deepEqual(await submit(png), { employeeId: 42 });
  assert.deepEqual(events, [['put', events[0][1]], ['create', events[0][1]]]);
});

test('a truncated PNG is rejected before writing photo or attendance', async () => {
  const { submit, events } = fixture();
  await assert.rejects(submit(png.subarray(0, 12)), (error) => error.getStatus() === 400);
  assert.deepEqual(events, []);
});

for (const cleanupError of [undefined, new Error('cleanup failed')]) {
  test(`duplicate attendance remains 409 when cleanup ${cleanupError ? 'fails' : 'succeeds'}`, async () => {
    const conflict = new Prisma.PrismaClientKnownRequestError('duplicate', { code: 'P2002', clientVersion: 'test' });
    const { submit, events } = fixture(conflict, cleanupError);
    await assert.rejects(submit(png), (error) => error.getStatus() === 409);
    const key = events[0][1];
    assert.deepEqual(events, [['put', key], ['create', key], ['remove', key]]);
  });
}
