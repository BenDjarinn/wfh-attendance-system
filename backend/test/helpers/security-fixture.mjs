import { JwtService } from '@nestjs/jwt';
import sharp from 'sharp';
import auth from '../../dist/apps/hr-service/src/modules/auth/auth.service.js';
import eligibilityModule from '../../dist/apps/hr-service/src/modules/auth/login-eligibility.service.js';
import authController from '../../dist/apps/hr-service/src/modules/auth/auth.controller.js';
import employees from '../../dist/apps/hr-service/src/modules/employees/employees.service.js';
import employeesController from '../../dist/apps/hr-service/src/modules/employees/employees.controller.js';
import hrDatabase from '../../dist/apps/hr-service/src/infrastructure/database/database.module.js';
import hrLimits from '../../dist/apps/hr-service/src/modules/auth/login-rate-limit.module.js';
import attendance from '../../dist/apps/attendance-service/src/modules/attendances/attendances.service.js';
import attendanceController from '../../dist/apps/attendance-service/src/modules/attendances/attendances.controller.js';
import attendanceDatabase from '../../dist/apps/attendance-service/src/infrastructure/database/database.module.js';
import photoModule from '../../dist/apps/attendance-service/src/infrastructure/photos/photo.module.js';
import gateway from '../../dist/apps/api-gateway/src/gateway.controller.js';
import upstream from '../../dist/apps/api-gateway/src/infrastructure/upstream/upstream.service.js';
import gatewayLimits from '../../dist/apps/api-gateway/src/common/login-rate-limit.module.js';
import prisma from '../../dist/generated/attendance/index.js';
import { startHttpApp } from './http-app.mjs';

export const png = await sharp({ create: { width: 2, height: 2, channels: 3, background: 'white' } }).png().toBuffer();
export const jpeg = await sharp({ create: { width: 2, height: 2, channels: 3, background: 'white' } }).jpeg().toBuffer();
export const webp = await sharp({ create: { width: 2, height: 2, channels: 3, background: 'white' } }).webp().toBuffer();

export function photoForm(bytes = png, field = 'photo', type = 'image/png', filename = 'synthetic.png') {
  const form = new FormData();
  form.append(field, new Blob([bytes], { type }), filename);
  return form;
}

export async function securityFixture(t) {
  const jwt = new JwtService({ secret: 'isolated-http-tests-only-not-a-deployment-secret', signOptions: { algorithm: 'HS256', expiresIn: '15m' } });
  const users = new Map([
    [1, { id: 1, role: 'HR_ADMIN', active: true, employee: null }],
    [2, { id: 2, role: 'EMPLOYEE', active: true, employee: { id: 42 } }],
    [3, { id: 3, role: 'EMPLOYEE', active: false, employee: { id: 43 } }],
    [4, { id: 4, role: 'EMPLOYEE', active: true, employee: null }],
    [5, { id: 5, role: 'HR_ADMIN', active: false, employee: null }],
    [6, { id: 6, role: 'EMPLOYEE', active: true, employee: { id: 77 } }],
  ]);
  const events = [];
  const photos = new Map();
  const rows = [];
  let nextId = 2;
  function reset() {
    events.length = 0;
    photos.clear();
    photos.set('existing-synthetic-photo', png);
    rows.length = 0;
    rows.push({ id: 1, employeeId: 42, attendanceDate: new Date('2020-01-01'), submittedAt: new Date('2020-01-01'), photoKey: 'existing-synthetic-photo', photoType: 'image/png' });
  }
  reset();
  const hrDb = {
    user: { findUnique: async ({ where }) => users.get(where.id) ?? null },
    employee: {
      findMany: async () => { events.push(['employees.read']); return []; },
      create: async () => { events.push(['employees.create']); return { id: 42 }; },
      update: async () => { events.push(['employees.update']); return { id: 42 }; },
    },
  };
  const hr = await startHttpApp({
    controllers: [authController.AuthController, employeesController.EmployeesController],
    imports: [hrLimits.HrLoginRateLimitModule],
    providers: [auth.AuthService, employees.EmployeesService, { provide: eligibilityModule.LoginEligibilityService, useValue: { assertAllowed: async () => {} } }, { provide: hrDatabase.HrDatabase, useValue: hrDb }, { provide: JwtService, useValue: jwt }],
  });
  t.after(() => hr.app.close());
  const previousHrUrl = process.env.HR_SERVICE_URL;
  process.env.HR_SERVICE_URL = hr.url;
  t.after(() => {
    if (previousHrUrl === undefined) delete process.env.HR_SERVICE_URL;
    else process.env.HR_SERVICE_URL = previousHrUrl;
  });
  const attendanceDb = { attendance: {
    create: async ({ data }) => {
      events.push(['attendances.create', data]);
      if (rows.some(row => row.employeeId === data.employeeId && +row.attendanceDate === +data.attendanceDate)) {
        throw new prisma.Prisma.PrismaClientKnownRequestError('synthetic duplicate', { code: 'P2002', clientVersion: 'test' });
      }
      const row = { id: nextId++, ...data };
      rows.push(row);
      return { id: row.id, employeeId: row.employeeId, attendanceDate: row.attendanceDate, submittedAt: row.submittedAt };
    },
    findMany: async () => { events.push(['attendances.read']); return rows.map(({ id, employeeId, attendanceDate, submittedAt }) => ({ id, employeeId, attendanceDate, submittedAt })); },
    findUnique: async ({ where }) => { events.push(['attendances.photo']); return rows.find(row => row.id === where.id) ?? null; },
  } };
  const photoStore = {
    put: async (key, bytes) => { events.push(['photos.put', key]); photos.set(key, bytes); },
    get: async key => { events.push(['photos.get', key]); return photos.get(key); },
    remove: async key => { events.push(['photos.remove', key]); photos.delete(key); },
  };
  const attendanceApp = await startHttpApp({
    controllers: [attendanceController.AttendancesController], validation: false,
    providers: [attendance.AttendanceService, { provide: attendanceDatabase.AttendanceDatabase, useValue: attendanceDb }, { provide: photoModule.PhotoStore, useValue: photoStore }],
  });
  t.after(() => attendanceApp.app.close());
  const forwarding = new upstream.UpstreamService();
  forwarding.hr = hr.url;
  forwarding.attendance = attendanceApp.url;
  const edge = await startHttpApp({
    controllers: [gateway.GatewayController], imports: [gatewayLimits.GatewayLoginRateLimitModule],
    providers: [{ provide: upstream.UpstreamService, useValue: forwarding }],
  });
  t.after(() => edge.app.close());
  const bearer = (sub, options = {}) => `Bearer ${jwt.sign({ sub }, options)}`;
  return {
    hr: hr.url, attendance: attendanceApp.url, edge: edge.url, users, events, photos, rows, reset,
    tokens: {
      hr: bearer(1), employee: bearer(2), otherEmployee: bearer(6), inactiveEmployee: bearer(3), orphanEmployee: bearer(4), inactiveHr: bearer(5),
      expired: bearer(2, { expiresIn: -1 }), forged: bearer(2, { secret: 'a-different-isolated-test-signing-secret' }),
      wrongAlgorithm: bearer(2, { algorithm: 'HS512' }), unknown: bearer(999), invalidSubject: bearer(0), stringSubject: bearer('2'), malformed: 'Bearer not-a-jwt',
      claimedHr: `Bearer ${jwt.sign({ sub: 2, role: 'HR_ADMIN', employeeId: 999 })}`,
      claimedEmployee: `Bearer ${jwt.sign({ sub: 1, role: 'EMPLOYEE', employeeId: 42 })}`,
    },
  };
}
