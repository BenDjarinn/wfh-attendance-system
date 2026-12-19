import assert from 'node:assert/strict';
import { test } from 'node:test';
import { UnauthorizedException } from '@nestjs/common';
import gateway from '../dist/apps/api-gateway/src/gateway.controller.js';
import upstream from '../dist/apps/api-gateway/src/infrastructure/upstream/upstream.service.js';
import gatewayLimits from '../dist/apps/api-gateway/src/common/login-rate-limit.module.js';
import authController from '../dist/apps/hr-service/src/modules/auth/auth.controller.js';
import auth from '../dist/apps/hr-service/src/modules/auth/auth.service.js';
import hrLimits from '../dist/apps/hr-service/src/modules/auth/login-rate-limit.module.js';
import { startHttpApp, request } from './helpers/http-app.mjs';

async function fixture(t, succeeds = false) {
  let attempts = 0;
  const hr = await startHttpApp({
    controllers: [authController.AuthController], imports: [hrLimits.HrLoginRateLimitModule],
    providers: [{ provide: auth.AuthService, useValue: { login: async () => {
      attempts++;
      if (!succeeds) throw new UnauthorizedException('Synthetic login failure');
      return { role: 'EMPLOYEE', accessToken: 'synthetic-not-a-real-token' };
    }, identity: async () => ({ userId: 1 }) } }],
  });
  t.after(() => hr.app.close());
  const forwarding = new upstream.UpstreamService();
  forwarding.hr = hr.url;
  const edge = await startHttpApp({
    controllers: [gateway.GatewayController], imports: [gatewayLimits.GatewayLoginRateLimitModule],
    providers: [{ provide: upstream.UpstreamService, useValue: forwarding }],
  });
  t.after(() => edge.app.close());
  return { hr: hr.url, edge: edge.url, attempts: () => attempts };
}

test('Gateway limits ten login attempts per IP even when emails and spoofed proxy headers change', async t => {
  const f = await fixture(t);
  for (let index = 0; index < 10; index++) {
    const response = await request(f.edge, '/login', { method: 'POST', body: { email: `attempt${index}@example.test`, password: 'wrong' }, headers: { 'X-Forwarded-For': `192.0.2.${index + 1}`, 'X-Real-IP': `198.51.100.${index + 1}` } });
    assert.equal(response.status, 401);
  }
  const blocked = await request(f.edge, '/login', { method: 'POST', body: { email: 'another@example.test', password: 'wrong' }, headers: { 'X-Forwarded-For': '203.0.113.99' } });
  assert.equal(blocked.status, 429);
  assert(Number(blocked.headers.get('retry-after')) > 0);
  assert.equal(f.attempts(), 10);
  assert.equal((await request(f.edge, '/health')).status, 200);
});

test('HR account limit combines email casing and Gateway forwards 429 with Retry-After', async t => {
  const f = await fixture(t);
  for (let index = 0; index < 5; index++) {
    assert.equal((await request(f.edge, '/login', { method: 'POST', body: { email: index % 2 ? 'ACCOUNT@EXAMPLE.TEST' : 'account@example.test', password: 'wrong' } })).status, 401);
  }
  const blocked = await request(f.edge, '/login', { method: 'POST', body: { email: 'Account@example.test', password: 'wrong' } });
  assert.equal(blocked.status, 429);
  assert(Number(blocked.headers.get('retry-after')) > 0);
  assert.equal(f.attempts(), 5);
  assert.equal((await request(f.edge, '/login', { method: 'POST', body: { email: 'different@example.test', password: 'wrong' } })).status, 401);
});

test('direct HR login cannot bypass the account limit and successful logins also count', async t => {
  const f = await fixture(t, true);
  for (let index = 0; index < 5; index++) {
    assert.equal((await request(f.hr, '/login', { method: 'POST', body: { email: 'account@example.test', password: 'synthetic' } })).status, 201);
  }
  assert.equal((await request(f.hr, '/login', { method: 'POST', body: { email: 'account@example.test', password: 'synthetic' }, headers: { 'X-Forwarded-For': '192.0.2.50' } })).status, 429);
  assert.equal(f.attempts(), 5);
  assert.equal((await request(f.hr, '/internal/identity')).status, 200);
});

test('malformed login bodies remain validated and cannot evade the Gateway IP limit', async t => {
  const f = await fixture(t);
  for (let index = 0; index < 10; index++) {
    assert.equal((await request(f.edge, '/login', { method: 'POST', body: { email: `invalid${index}`, password: 'wrong' } })).status, 400);
  }
  assert.equal((await request(f.edge, '/login', { method: 'POST', body: { email: 'valid@example.test', password: 'wrong' } })).status, 429);
  assert.equal(f.attempts(), 0);
});

test('concurrent requests cannot exceed the per-account or per-IP login budgets', async t => {
  const f = await fixture(t);
  const accountResponses = await Promise.all(Array.from({ length: 20 }, () => request(f.hr, '/login', {
    method: 'POST', body: { email: 'concurrent@example.test', password: 'wrong' },
  })));
  assert.equal(accountResponses.filter(response => response.status === 401).length, 5);
  assert.equal(accountResponses.filter(response => response.status === 429).length, 15);
  const ipResponses = await Promise.all(Array.from({ length: 20 }, (_, index) => request(f.edge, '/login', {
    method: 'POST', body: { email: `parallel${index}@example.test`, password: 'wrong' },
  })));
  assert.equal(ipResponses.filter(response => response.status === 401).length, 10);
  assert.equal(ipResponses.filter(response => response.status === 429).length, 10);
  assert.equal(f.attempts(), 15);
});
