import { JwtService } from '@nestjs/jwt';
import registration from '../../dist/apps/hr-service/src/modules/auth/hr-registration.controller.js';
import provisioning from '../../dist/apps/hr-service/src/modules/auth/hr-account-provisioning.service.js';
import authController from '../../dist/apps/hr-service/src/modules/auth/auth.controller.js';
import auth from '../../dist/apps/hr-service/src/modules/auth/auth.service.js';
import eligibilityModule from '../../dist/apps/hr-service/src/modules/auth/login-eligibility.service.js';
import employeesController from '../../dist/apps/hr-service/src/modules/employees/employees.controller.js';
import employees from '../../dist/apps/hr-service/src/modules/employees/employees.service.js';
import database from '../../dist/apps/hr-service/src/infrastructure/database/database.module.js';
import gateway from '../../dist/apps/api-gateway/src/gateway.controller.js';
import upstream from '../../dist/apps/api-gateway/src/infrastructure/upstream/upstream.service.js';
import gatewayLimits from '../../dist/apps/api-gateway/src/common/login-rate-limit.module.js';
import hrLimits from '../../dist/apps/hr-service/src/modules/auth/login-rate-limit.module.js';
import prisma from '../../dist/generated/hr/index.js';
import passwords from '../../dist/apps/hr-service/src/modules/auth/utils/password.js';
import { startHttpApp } from './http-app.mjs';

export async function hrRegistrationFixture(t, { createError, nipStart = 0, eligibility = { assertAllowed: async () => {} } } = {}) {
  const users = new Map();
  const employeeRows = new Map();
  const writes = [];
  const oldHash = await passwords.hashPassword('Synthetic-existing-password-2026');
  for (const [index, role, active] of [[1, 'HR_ADMIN', true], [2, 'HR_ADMIN', false], [3, 'EMPLOYEE', true], [4, 'EMPLOYEE', false]]) {
    users.set(index, { id: index, email: `existing${index}@example.test`, role, active, passwordHash: oldHash, employee: role === 'EMPLOYEE' ? { id: index } : null });
  }
  let nextId = 100;
  function uniqueConflict() { return new prisma.Prisma.PrismaClientKnownRequestError('Synthetic duplicate', { code: 'P2002', clientVersion: 'test' }); }
  let lastNip = nipStart;
  let transactionQueue = Promise.resolve();
  const db = {
    $transaction: async fn => {
      const previous = transactionQueue;
      let unlock;
      transactionQueue = new Promise(resolve => { unlock = resolve; });
      await previous;
      const saved = { users: structuredClone([...users]), employees: structuredClone([...employeeRows]), lastNip, nextId, writes: writes.length };
      try { return await fn(db); }
      catch (error) {
        users.clear(); for (const [id, row] of saved.users) users.set(id, row);
        employeeRows.clear(); for (const [id, row] of saved.employees) employeeRows.set(id, row);
        lastNip = saved.lastNip; nextId = saved.nextId; writes.length = saved.writes;
        throw error;
      } finally { unlock(); }
    },
    employeeNipSequence: {
      updateMany: async () => { if (lastNip >= 999999999) return { count: 0 }; lastNip++; return { count: 1 }; },
      findUniqueOrThrow: async () => ({ lastValue: lastNip }),
    },
    user: {
      findUnique: async ({ where }) => [...users.values()].find(row => where.id ? row.id === where.id : row.email === where.email) ?? null,
      create: async ({ data }) => {
        if (createError) throw createError;
        if ([...users.values()].some(row => row.email === data.email)) throw uniqueConflict();
        const user = { id: nextId++, ...data, employee: null };
        users.set(user.id, user); writes.push({ kind: 'hr', id: user.id });
        return { id: user.id, email: user.email, role: user.role, active: user.active };
      },
    },
    employee: {
      findMany: async () => [...employeeRows.values()].reverse(),
      create: async ({ data }) => {
        if (data.user.connect) {
          const { user: { connect }, creator, ...profile } = data;
          const user = users.get(connect.id);
          if (user.employee || [...employeeRows.values()].some(row => row.nip === profile.nip)) throw uniqueConflict();
          const id = nextId++;
          const row = { id, ...profile, user: { email: user.email, active: user.active } };
          user.employee = { id }; employeeRows.set(id, row); writes.push({ kind: 'self-profile', id, creator: creator.connect.id });
          return row;
        }
        const { user: { create: account }, creator, ...profile } = data;
        if ([...users.values()].some(row => row.email === account.email) || [...employeeRows.values()].some(row => row.nip === profile.nip)) throw uniqueConflict();
        const id = nextId++;
        const user = { id: nextId++, ...account, active: true, employee: { id } };
        users.set(user.id, user);
        const row = { id, ...profile, user: { email: user.email, active: true } };
        employeeRows.set(id, row); writes.push({ kind: 'employee', id, creator: creator.connect.id });
        return row;
      },
      update: async ({ where, data }) => {
        const row = employeeRows.get(where.id);
        if (!row) throw new prisma.Prisma.PrismaClientKnownRequestError('Synthetic employee missing', { code: 'P2025', clientVersion: 'test' });
        const { editor, user, ...profile } = data;
        const account = [...users.values()].find(account => account.employee?.id === row.id);
        if (profile.nip !== undefined && [...employeeRows.values()].some(other => other.id !== row.id && other.nip === profile.nip)) throw uniqueConflict();
        if (user?.update.email !== undefined && [...users.values()].some(other => other.id !== account.id && other.email === user.update.email)) throw uniqueConflict();
        Object.assign(row, profile);
        if (user) { Object.assign(row.user, user.update); Object.assign(account, user.update); }
        writes.push({ kind: 'edit', id: row.id, editor: editor.connect.id });
        return row;
      },
    },
  };
  const jwt = new JwtService({ secret: 'isolated-registration-fixture-secret-2026', signOptions: { algorithm: 'HS256', expiresIn: '15m' } });
  const hr = await startHttpApp({
    controllers: [registration.HrRegistrationController, authController.AuthController, employeesController.EmployeesController],
    imports: [hrLimits.HrLoginRateLimitModule],
    providers: [provisioning.HrAccountProvisioningService, auth.AuthService, employees.EmployeesService,
      { provide: eligibilityModule.LoginEligibilityService, useValue: eligibility },
      { provide: database.HrDatabase, useValue: db }, { provide: JwtService, useValue: jwt }],
  });
  t.after(() => hr.app.close());
  const forwarding = new upstream.UpstreamService();
  forwarding.hr = hr.url;
  const edge = await startHttpApp({
    controllers: [gateway.GatewayController], imports: [gatewayLimits.GatewayLoginRateLimitModule],
    providers: [{ provide: upstream.UpstreamService, useValue: forwarding }],
  });
  t.after(() => edge.app.close());
  return { hr: hr.url, edge: edge.url, users, employeeRows, writes, jwt };
}
