import assert from 'node:assert/strict';
import test from 'node:test';
import { businessDate } from '../apps/attendance-service/src/modules/attendances/utils/business-date.ts';

const dateIn = (instant, zone) => businessDate(new Date(instant), zone).toISOString();

test('Jakarta business date changes at midnight WIB, not midnight UTC', () => {
  assert.equal(dateIn('2026-12-31T16:59:59.999Z', 'Asia/Jakarta'), '2026-12-31T00:00:00.000Z');
  assert.equal(dateIn('2026-12-31T17:00:00.000Z', 'Asia/Jakarta'), '2027-01-01T00:00:00.000Z');
});

test('the configured zone determines the business date', () => {
  const instant = '2026-01-01T02:00:00.000Z';
  assert.equal(dateIn(instant, 'UTC'), '2026-01-01T00:00:00.000Z');
  assert.equal(dateIn(instant, 'America/Los_Angeles'), '2025-12-31T00:00:00.000Z');
});
