// Run from root; built backend + installed Playwright required. All accounts/data are in-memory fixtures.
import assert from 'node:assert/strict'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createServer } from '../node_modules/vite/dist/node/index.js'
import { hrRegistrationFixture } from '../../backend/test/helpers/hr-registration-fixture.mjs'
if (!process.env.PLAYWRIGHT_DIR) throw new Error('Set PLAYWRIGHT_DIR to installed Playwright directory.')
const { chromium } = await import(pathToFileURL(join(process.env.PLAYWRIGHT_DIR, 'index.mjs')).href)
const { expect } = await import(pathToFileURL(join(process.env.PLAYWRIGHT_DIR, 'test.mjs')).href)
const cleanup = []
const password = 'Synthetic-existing-password-2026'
let browser
try {
  const fixture = await hrRegistrationFixture({ after: fn => cleanup.push(fn) })
  for (const [app, port] of [['hr', 5185], ['employee', 5186]]) {
    const root = resolve('frontend/apps', app)
    const server = await createServer({ root, configFile: resolve(root, 'vite.config.ts'), server: { host: '127.0.0.1', port, strictPort: true,
      proxy: { '/api': { target: fixture.edge, rewrite: path => path.replace(/^\/api(?=\/)/, '') } } } })
    await server.listen(); cleanup.push(() => server.close())
  }
  browser = await chromium.launch({ channel: 'msedge', headless: true })
  const context = await browser.newContext()
  // The registration fixture owns HR endpoints only; history is a browser-only empty fixture.
  await context.route(url => url.port === '5185' && url.pathname === '/api/attendances', route => route.fulfill({ json: { items: [], nextCursor: null } }))
  const errors = []
  context.on('page', page => page.on('pageerror', error => errors.push(error.message)))
  async function login(page, email) {
    await page.getByLabel('Email kerja', { exact: true }).fill(email)
    await page.getByLabel('Kata sandi', { exact: true }).fill(password)
    await page.getByRole('button', { name: 'Masuk', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Keluar', exact: true })).toBeVisible()
  }
  for (const [portal, port, role, id] of [['hr', 5185, 'HR_ADMIN', 1], ['employee', 5186, 'EMPLOYEE', 3]]) {
    const url = `http://127.0.0.1:${port}`, key = `wfh.session.${portal}.v1`
    const page = await context.newPage()
    let logins = 0
    page.on('request', req => { if (req.url().endsWith('/api/login')) logins++ })
    await page.goto(url)
    await login(page, `existing${id}@example.test`)
    const stored = await page.evaluate(key => sessionStorage.getItem(key), key)
    assert.equal(JSON.parse(stored).role, role)
    assert.equal(JSON.parse(stored).portal, portal)
    assert.equal(JSON.parse(stored).version, 1)
    assert.equal(stored.includes(password), false)
    assert.equal(await page.evaluate(() => localStorage.length), 0)
    if (portal === 'hr') {
      await page.getByRole('button', { name: 'Riwayat absensi', exact: true }).click()
      assert.equal(await page.evaluate(() => sessionStorage.getItem('wfh.hr.active-tab.v1')), 'attendances')
    }
    const originalLogins = logins
    await page.reload()
    await expect(page.getByRole('button', { name: 'Keluar', exact: true })).toBeVisible()
    assert.equal(logins, originalLogins, 'reload must not POST login or extend JWT')
    assert.equal(await page.evaluate(key => sessionStorage.getItem(key), key), stored)
    if (portal === 'hr') {
      await expect(page.getByRole('heading', { name: 'Riwayat absensi', exact: true })).toBeVisible()
      await expect(page.getByRole('button', { name: 'Riwayat absensi', exact: true })).toHaveAttribute('aria-current', 'page')
      await expect(page).toHaveTitle('HRD Monitoring Dashboard — Riwayat Absensi')
      await page.getByRole('button', { name: 'Karyawan', exact: true }).click()
      await page.reload()
      await expect(page.getByRole('button', { name: 'Karyawan', exact: true })).toHaveAttribute('aria-current', 'page')
      assert.equal(await page.evaluate(() => sessionStorage.getItem('wfh.hr.active-tab.v1')), 'employees')
      await page.evaluate(() => sessionStorage.setItem('wfh.hr.active-tab.v1', 'invalid-tab'))
      await page.reload()
      await expect(page.getByRole('button', { name: 'Karyawan', exact: true })).toHaveAttribute('aria-current', 'page')
      assert.equal(logins, originalLogins)
      console.log('PASS HR active tab: history/employee selection and page title survive reload without login; invalid tab safely defaults to employees.')
    }
    const independent = await context.newPage()
    await independent.goto(url)
    await expect(independent.getByRole('button', { name: 'Masuk', exact: true })).toBeVisible()
    assert.equal(await independent.evaluate(key => sessionStorage.getItem(key), key), null)
    await independent.close()
    if (portal === 'hr') {
      await page.getByRole('button', { name: 'Riwayat absensi', exact: true }).click()
      await page.evaluate(() => sessionStorage.setItem('unrelated', 'keep'))
      assert.equal(await page.evaluate(() => sessionStorage.getItem('wfh.hr.active-tab.v1')), 'attendances')
    }
    await page.getByRole('button', { name: 'Keluar', exact: true }).click()
    assert.equal(await page.evaluate(key => sessionStorage.getItem(key), key), null)
    if (portal === 'hr') {
      assert.equal(await page.evaluate(() => sessionStorage.getItem('wfh.hr.active-tab.v1')), null)
      assert.equal(await page.evaluate(() => sessionStorage.getItem('unrelated')), 'keep')
      await login(page, `existing${id}@example.test`)
      await expect(page.getByRole('button', { name: 'Karyawan', exact: true })).toHaveAttribute('aria-current', 'page')
      await expect(page).toHaveTitle('HRD Monitoring Dashboard — Manajemen Karyawan')
      await page.reload()
      await expect(page.getByRole('button', { name: 'Karyawan', exact: true })).toHaveAttribute('aria-current', 'page')
      await page.getByRole('button', { name: 'Keluar', exact: true }).click()
      console.log('PASS HR logout: history tab key cleared, unrelated storage preserved, next login and reload default to employees.')
    }
    await page.reload()
    await expect(page.getByRole('button', { name: 'Masuk', exact: true })).toBeVisible()

    const valid = JSON.parse(stored)
    const expired = fixture.jwt.sign({ sub: id, portal }, { expiresIn: -1 })
    const otherPortal = portal === 'hr' ? 'employee' : 'hr'
    for (const cache of ['broken-json', JSON.stringify({ ...valid, role: role === 'HR_ADMIN' ? 'EMPLOYEE' : 'HR_ADMIN' }), JSON.stringify({ ...valid, accessToken: expired }), JSON.stringify({ ...valid, accessToken: fixture.jwt.sign({ sub: id, portal: otherPortal }) })]) {
      await page.evaluate(({ key, cache, portal }) => {
        sessionStorage.setItem(key, cache); sessionStorage.setItem('unrelated', 'keep')
        if (portal === 'hr') sessionStorage.setItem('wfh.hr.active-tab.v1', 'attendances')
      }, { key, cache, portal })
      await page.reload()
      await expect(page.getByRole('button', { name: 'Masuk', exact: true })).toBeVisible()
      assert.equal(await page.evaluate(key => sessionStorage.getItem(key), key), null)
      assert.equal(await page.evaluate(() => sessionStorage.getItem('unrelated')), 'keep')
      if (portal === 'hr') assert.equal(await page.evaluate(() => sessionStorage.getItem('wfh.hr.active-tab.v1')), null)
    }
    await page.close()

    const rejected = await context.newPage()
    await rejected.goto(url)
    await rejected.evaluate(({ key, stored, portal }) => {
      sessionStorage.setItem(key, stored)
      if (portal === 'hr') sessionStorage.setItem('wfh.hr.active-tab.v1', 'attendances')
    }, { key, stored, portal })
    await rejected.route(url => url.pathname.startsWith('/api/'), route => route.fulfill({ status: 401, json: { message: 'Unauthorized' } }))
    await rejected.reload()
    if (portal === 'employee') {
      await rejected.getByLabel('Foto bukti', { exact: true }).setInputFiles({ name: 'synthetic.png', mimeType: 'image/png', buffer: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]) })
      await rejected.getByRole('button', { name: 'Absen hari ini', exact: true }).click()
    }
    await expect(rejected.getByRole('alert')).toContainText('Sesi berakhir')
    assert.equal(await rejected.evaluate(key => sessionStorage.getItem(key), key), null)
    if (portal === 'hr') {
      assert.equal(await rejected.evaluate(() => sessionStorage.getItem('wfh.hr.active-tab.v1')), null)
      await rejected.unrouteAll()
      await login(rejected, `existing${id}@example.test`)
      await expect(rejected.getByRole('button', { name: 'Karyawan', exact: true })).toHaveAttribute('aria-current', 'page')
    }
    await rejected.close()

    const blocked = await context.newPage()
    await blocked.addInitScript(() => { Object.defineProperty(window, 'sessionStorage', { configurable: true, get() { throw new DOMException('Storage blocked', 'SecurityError') } }) })
    await blocked.goto(url)
    await login(blocked, `existing${id}@example.test`)
    if (portal === 'hr') {
      await blocked.getByRole('button', { name: 'Riwayat absensi', exact: true }).click()
      await expect(blocked.getByRole('button', { name: 'Riwayat absensi', exact: true })).toHaveAttribute('aria-current', 'page')
      await blocked.getByRole('button', { name: 'Karyawan', exact: true }).click()
      await expect(blocked.getByRole('button', { name: 'Karyawan', exact: true })).toHaveAttribute('aria-current', 'page')
    }
    await blocked.getByRole('button', { name: 'Keluar', exact: true }).click()
    await expect(blocked.getByRole('button', { name: 'Masuk', exact: true })).toBeVisible()
    await blocked.close()

    const idle = await context.newPage()
    await idle.goto(url)
    const shortToken = fixture.jwt.sign({ sub: id, portal }, { expiresIn: 4 })
    await idle.route('**/api/login', route => route.fulfill({ json: { role, accessToken: shortToken } }), { times: 1 })
    await login(idle, `existing${id}@example.test`)
    if (portal === 'hr') {
      await idle.getByRole('button', { name: 'Riwayat absensi', exact: true }).click()
      assert.equal(await idle.evaluate(() => sessionStorage.getItem('wfh.hr.active-tab.v1')), 'attendances')
    }
    await expect(idle.getByRole('alert')).toContainText('Sesi berakhir', { timeout: 9000 })
    assert.equal(await idle.evaluate(key => sessionStorage.getItem(key), key), null)
    if (portal === 'hr') {
      assert.equal(await idle.evaluate(() => sessionStorage.getItem('wfh.hr.active-tab.v1')), null)
      await login(idle, `existing${id}@example.test`)
      await expect(idle.getByRole('button', { name: 'Karyawan', exact: true })).toHaveAttribute('aria-current', 'page')
      console.log('PASS HR session end: 401/idle expiry/expired cache clear active tab; re-login opens employees.')
    }
    await idle.close()
    console.log(`PASS ${portal}: real fixture JWT survives reload, no repeat login, logout clears, new tab isolated, corrupt/expired/wrong-portal removed, restored-session 401 clears, blocked storage fallback, idle expiry clears.`)
  }

  const employee = await context.newPage()
  await employee.goto('http://127.0.0.1:5186')
  await login(employee, 'existing1@example.test')
  await expect(employee.getByRole('heading', { name: 'Lengkapi profil karyawan' })).toBeVisible()
  await employee.reload()
  await expect(employee.getByRole('heading', { name: 'Lengkapi profil karyawan' })).toBeVisible()
  await employee.getByLabel('Nama lengkap', { exact: true }).fill('HR Sintetis')
  await employee.getByLabel('Jabatan', { exact: true }).fill('HRD')
  await employee.getByLabel('Tanggal mulai kerja', { exact: true }).fill('2026-01-01')
  await employee.getByLabel('Departemen', { exact: true }).selectOption('HR')
  await employee.getByRole('button', { name: 'Simpan profil saya', exact: true }).click()
  await expect(employee.getByLabel('Foto bukti', { exact: true })).toBeVisible()
  assert.equal(await employee.evaluate(() => JSON.parse(sessionStorage.getItem('wfh.session.employee.v1')).needsEmployeeProfile), false)
  await employee.reload()
  await expect(employee.getByLabel('Foto bukti', { exact: true })).toBeVisible()
  await expect(employee.getByRole('heading', { name: 'Lengkapi profil karyawan' })).toHaveCount(0)
  const employeeStored = await employee.evaluate(() => sessionStorage.getItem('wfh.session.employee.v1'))
  const hr = await context.newPage()
  await hr.goto('http://127.0.0.1:5185')
  await login(hr, 'existing1@example.test')
  await hr.getByRole('button', { name: 'Keluar', exact: true }).click()
  assert.equal(await employee.evaluate(() => sessionStorage.getItem('wfh.session.employee.v1')), employeeStored)
  await expect(employee.getByRole('button', { name: 'Keluar', exact: true })).toBeVisible()
  assert.deepEqual(errors, [])
  console.log('PASS HR dual portals: pending/completed own profile survives refresh, HR logout leaves employee session intact. No real DB/account writes.')
} finally {
  if (browser) await browser.close()
  for (const fn of cleanup.reverse()) await fn()
}
