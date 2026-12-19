// Run from repository root. Backend must already be built; all data is in memory.
// PLAYWRIGHT_DIR points to an existing Playwright package.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createServer } from '../node_modules/vite/dist/node/index.js'
import { hrRegistrationFixture } from '../../backend/test/helpers/hr-registration-fixture.mjs'
import { securityFixture, png, webp } from '../../backend/test/helpers/security-fixture.mjs'
import { artifactDirectory } from './artifact-path.mjs'

const playwrightDir = process.env.PLAYWRIGHT_DIR
if (!playwrightDir) throw new Error('Set PLAYWRIGHT_DIR to an installed playwright package directory.')
const { chromium } = await import(pathToFileURL(join(playwrightDir, 'index.mjs')).href)
const { expect } = await import(pathToFileURL(join(playwrightDir, 'test.mjs')).href)
const cleanup = []
const output = artifactDirectory('ui-standardization')
await mkdir(output, { recursive: true })
const password = 'Synthetic-existing-password-2026'
const errors = []
let browser
try {
  const hr = await hrRegistrationFixture({ after: fn => cleanup.push(fn) })
  hr.employeeRows.set(3, { id: 3, nip: 'LEGACY-DEMO', fullName: 'Karyawan Lama Sintetis', department: 'Legacy Division', jobTitle: 'Tester', phoneNumber: null, joinDate: new Date('2020-01-01'), user: { email: 'existing3@example.test', active: true } })
  const attendance = await securityFixture({ after: fn => cleanup.push(fn) })
  for (const [app, port, target] of [['hr', 5183, hr.edge], ['employee', 5184, attendance.edge]]) {
    const root = resolve('frontend/apps', app)
    const server = await createServer({ root, configFile: resolve(root, 'vite.config.ts'), server: {
      host: '127.0.0.1', port, strictPort: true,
      proxy: { '/api': { target, rewrite: path => path.replace(/^\/api(?=\/)/, '') } },
    } })
    await server.listen()
    cleanup.push(() => server.close())
  }
  browser = await chromium.launch({ channel: 'msedge', headless: true })
  const context = await browser.newContext({ viewport: { width: 1366, height: 950 } })
  context.on('page', page => page.on('pageerror', error => errors.push(error.message)))
  async function login(page, email = 'existing1@example.test', pass = password) {
    await page.getByLabel('Email kerja', { exact: true }).fill(email)
    await page.getByLabel('Kata sandi', { exact: true }).fill(pass)
    await page.getByRole('button', { name: 'Masuk', exact: true }).click()
  }
  const page = await context.newPage()
  await page.goto('http://127.0.0.1:5183')
  await expect(page).toHaveTitle('HRD Monitoring Dashboard — Masuk HR')
  await page.getByRole('button', { name: 'Masuk', exact: true }).click()
  await expect(page.locator('#email-error')).toBeVisible()
  await expect(page.locator('#password-error')).toBeVisible()
  await page.screenshot({ path: join(output, 'hr-login-validation.png'), fullPage: true })
  await page.getByRole('button', { name: 'Daftar akun HRD' }).click()
  await expect(page).toHaveTitle('HRD Monitoring Dashboard — Daftar akun HRD')
  await page.getByLabel('Email', { exact: true }).fill('new-hr@example.test')
  await page.getByLabel('Kata sandi', { exact: true }).fill(password)
  await page.getByLabel('Konfirmasi kata sandi').fill('Different-password')
  await page.getByRole('button', { name: 'Daftar HRD', exact: true }).click()
  await expect(page.locator('#confirm-password-error')).toHaveText('Konfirmasi kata sandi tidak cocok.')
  await page.getByLabel('Konfirmasi kata sandi').fill(password)
  let releaseRegistration
  const registrationGate = new Promise(resolve => { releaseRegistration = resolve })
  await page.route('**/api/hr/register', async route => { await registrationGate; await route.continue() }, { times: 1 })
  await page.getByRole('button', { name: 'Daftar HRD', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Sedang mendaftar…' })).toBeDisabled()
  await expect(page.getByLabel('Email', { exact: true })).toBeDisabled()
  releaseRegistration()
  await expect(page.getByRole('status')).toContainText('berhasil dibuat')
  await page.getByRole('button', { name: 'Masuk HR', exact: true }).click()
  await login(page, 'new-hr@example.test')
  await expect(page).toHaveTitle('HRD Monitoring Dashboard — Manajemen Karyawan')
  await expect(page.getByRole('button', { name: 'Muat ulang', exact: true })).toBeEnabled()
  const employeeReloadStyle = await page.getByRole('button', { name: 'Muat ulang', exact: true }).evaluate(element => {
    const s = getComputedStyle(element); return { bg: s.backgroundColor, color: s.color, border: s.borderColor, height: s.minHeight }
  })
  await page.screenshot({ path: join(output, 'hr-employees-desktop.png'), fullPage: true })
  await page.getByRole('button', { name: 'Tambah karyawan', exact: true }).click()
  await expect(page).toHaveTitle('HRD Monitoring Dashboard — Tambah Karyawan')
  await expect(page.getByRole('button', { name: 'Tambah karyawan', exact: true })).toHaveCount(0)
  await expect(page.getByLabel('Departemen', { exact: true })).toBeEnabled()
  await page.getByRole('button', { name: 'Simpan', exact: true }).click()
  await expect(page.getByLabel('NIP', { exact: true })).toHaveAttribute('readonly', '')
  await expect(page.locator('#employee-password-error')).toBeVisible()
  await expect(page.getByLabel('Nama lengkap', { exact: true })).toBeFocused()
  const fields = { fullName: 'Karyawan Baru Sintetis', department: 'IT', jobTitle: 'Engineer', phoneNumber: '+6281234567890', joinDate: '2026-12-18', email: 'new-employee@example.test', password }
  for (const [name, value] of Object.entries(fields)) {
    if (name === 'department') await page.locator(`[name="${name}"]`).selectOption(value)
    else await page.locator(`[name="${name}"]`).fill(value)
  }
  let releaseCreate
  const createGate = new Promise(resolve => { releaseCreate = resolve })
  await page.route('**/api/employees', async route => { await createGate; await route.continue() }, { times: 1 })
  await page.getByRole('button', { name: 'Simpan', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Menyimpan…' })).toBeDisabled()
  await expect(page.getByLabel('NIP', { exact: true })).toBeDisabled()
  releaseCreate()
  await expect(page.getByText('Karyawan dan akun kerja berhasil dibuat.', { exact: true })).toBeVisible()
  assert([...hr.employeeRows.values()].some(row => row.nip === 'EMP000000001'))
  await page.getByRole('button', { name: /Ubah data Karyawan Lama Sintetis/ }).click()
  await expect(page).toHaveTitle('HRD Monitoring Dashboard — Ubah Karyawan')
  await expect(page.getByLabel('NIP', { exact: true })).toHaveValue('LEGACY-DEMO')
  await expect(page.getByLabel('NIP', { exact: true })).toHaveAttribute('readonly', '')
  await expect(page.getByLabel('Departemen', { exact: true })).toHaveValue('Legacy Division')
  await page.getByLabel('Jabatan', { exact: true }).fill('Senior Tester')
  await page.getByRole('button', { name: 'Simpan', exact: true }).click()
  await expect(page.getByText('Perubahan data karyawan tersimpan.', { exact: true })).toBeVisible()
  assert.equal(hr.employeeRows.get(3).nip, 'LEGACY-DEMO')
  assert.equal(hr.employeeRows.get(3).department, 'Legacy Division')
  await page.getByRole('button', { name: /Ubah data Karyawan Baru Sintetis/ }).click()
  await expect(page.getByLabel('Departemen', { exact: true })).toHaveValue('IT')
  await page.getByLabel('Email kerja', { exact: true }).fill('existing3@example.test')
  await page.getByRole('button', { name: 'Simpan', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Email atau NIP sudah terdaftar.')
  await page.getByLabel('Email kerja', { exact: true }).fill('updated-employee@example.test')
  await expect(page.getByLabel('NIP', { exact: true })).toHaveValue('EMP000000001')
  await page.getByLabel('Status Karyawan', { exact: true }).selectOption('false')
  await page.screenshot({ path: join(output, 'hr-edit-desktop.png'), fullPage: true })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: join(output, 'hr-edit-mobile.png'), fullPage: true })
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await page.getByRole('button', { name: 'Simpan', exact: true }).click()
  await expect(page.getByText('Perubahan data karyawan tersimpan.', { exact: true })).toBeVisible()
  await page.setViewportSize({ width: 1366, height: 950 })
  const updated = [...hr.employeeRows.values()].find(row => row.nip === 'EMP000000001')
  assert.equal(updated.user.email, 'updated-employee@example.test')
  assert.equal(updated.user.active, false)
  console.log('PASS HR: titles, login errors, registration, create, historical edit, conflict, email/NIP/status, responsive form')

  // Monitoring uses the isolated attendance fixture, keeping all API writes off the real DB.
  await page.route('**/api/attendances**', async route => {
    const response = await fetch(`${attendance.edge}${new URL(route.request().url()).pathname.replace(/^\/api/, '')}`, { headers: { Authorization: attendance.tokens.hr } })
    await route.fulfill({ status: response.status, contentType: response.headers.get('content-type') ?? '', body: Buffer.from(await response.arrayBuffer()) })
  })
  await page.getByRole('button', { name: 'Riwayat absensi', exact: true }).click()
  await expect(page).toHaveTitle('HRD Monitoring Dashboard — Riwayat Absensi')
  await expect(page.getByRole('button', { name: 'Muat ulang', exact: true })).toBeEnabled()
  const attendanceReloadStyle = await page.getByRole('button', { name: 'Muat ulang', exact: true }).evaluate(element => {
    const s = getComputedStyle(element); return { bg: s.backgroundColor, color: s.color, border: s.borderColor, height: s.minHeight }
  })
  assert.deepEqual(attendanceReloadStyle, employeeReloadStyle)
  await page.getByRole('button', { name: 'Buka foto absensi 1', exact: true }).click()
  await expect(page).toHaveTitle('HRD Monitoring Dashboard — Foto Bukti WFH')
  await expect(page.getByAltText('Bukti absensi nomor 1')).toBeVisible()
  await page.getByRole('button', { name: 'Tutup foto', exact: true }).click()
  await expect(page).toHaveTitle('HRD Monitoring Dashboard — Riwayat Absensi')
  await page.screenshot({ path: join(output, 'hr-attendance-desktop.png'), fullPage: true })
  console.log('PASS HR monitoring: reload button computed styles match, read-only history and private photo')

  const employee = await context.newPage()
  await employee.route('**/api/login', route => route.fulfill({ json: { role: 'EMPLOYEE', accessToken: attendance.tokens.employee.slice(7) } }))
  await employee.goto('http://127.0.0.1:5184')
  await expect(employee).toHaveTitle('WFH Attendance Portal — Masuk karyawan')
  await login(employee, 'synthetic-employee@example.test')
  await expect(employee).toHaveTitle('WFH Attendance Portal — Absensi Karyawan')
  await expect(employee.getByRole('img', { name: /Ilustrasi meja kerja terang/ })).toBeVisible()
  assert(await employee.getByRole('img').evaluate(image => image.complete && image.naturalWidth > 0))
  let uploads = 0
  employee.on('request', request => { if (request.url().endsWith('/api/attendances') && request.method() === 'POST') uploads++ })
  const upload = employee.getByLabel('Foto bukti', { exact: true })
  const submit = employee.getByRole('button', { name: 'Absen hari ini', exact: true })
  await submit.click()
  await expect(employee.locator('#photo-error')).toContainText('Pilih foto')
  await upload.setInputFiles({ name: 'bad.gif', mimeType: 'image/gif', buffer: Buffer.from('synthetic') })
  await submit.click()
  await expect(employee.locator('#photo-error')).toContainText('JPEG, PNG, atau WebP')
  await upload.setInputFiles({ name: 'large.webp', mimeType: 'image/webp', buffer: Buffer.alloc(5 * 1024 * 1024 + 1) })
  await submit.click()
  await expect(employee.locator('#photo-error')).toContainText('maksimal 5 MiB')
  await upload.setInputFiles([])
  await submit.click()
  await expect(employee.locator('#photo-error')).toContainText('Pilih foto')
  assert.equal(uploads, 0)
  await upload.setInputFiles({ name: 'fake.webp', mimeType: 'image/webp', buffer: Buffer.from('not an image') })
  await submit.click()
  await expect(employee.getByRole('alert')).toContainText('Foto ditolak')
  assert.equal(await employee.evaluate(() => JSON.parse(sessionStorage.getItem('wfh.session.employee.v1')).attendanceStatus), undefined)
  await upload.setInputFiles({ name: 'synthetic.webp', mimeType: 'image/webp', buffer: webp })
  await employee.screenshot({ path: join(output, 'employee-upload-desktop.png'), fullPage: true })
  await employee.setViewportSize({ width: 390, height: 844 })
  await employee.screenshot({ path: join(output, 'employee-upload-mobile.png'), fullPage: true })
  assert(await employee.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  let releaseUpload
  const uploadGate = new Promise(resolve => { releaseUpload = resolve })
  await employee.route('**/api/attendances', async route => { await uploadGate; await route.continue() })
  await submit.click()
  await expect(employee.getByRole('button', { name: 'Sedang mengirim…' })).toBeDisabled()
  await expect(upload).toBeDisabled()
  releaseUpload()
  await expect(employee.getByRole('status')).toContainText('Absensi berhasil dicatat.')
  await expect(employee).toHaveTitle('WFH Attendance Portal — Absensi Tercatat')
  await expect(employee.getByRole('button', { name: 'Absensi tercatat', exact: true })).toBeDisabled()
  const completedUploads = uploads
  const savedCompletion = await employee.evaluate(() => sessionStorage.getItem('wfh.session.employee.v1'))
  assert.equal(JSON.parse(savedCompletion).attendanceStatus, 'recorded')
  assert.equal(savedCompletion.includes('synthetic.webp'), false, 'photo/file values must not be stored')
  await employee.reload()
  await expect(employee.getByRole('button', { name: 'Absensi tercatat', exact: true })).toBeDisabled()
  await expect(employee.getByRole('status')).toContainText('Absensi berhasil dicatat.')
  await expect(employee).toHaveTitle('WFH Attendance Portal — Absensi Tercatat')
  assert.equal(uploads, completedUploads, 'reload must not resubmit attendance')
  await employee.getByRole('button', { name: 'Keluar', exact: true }).click()
  await login(employee, 'synthetic-employee@example.test')
  await expect(submit).toBeEnabled()
  await upload.setInputFiles({ name: 'synthetic.png', mimeType: 'image/png', buffer: png })
  await submit.click()
  await expect(employee.getByRole('status')).toContainText('Kamu sudah absen untuk hari ini.')
  assert.equal(await employee.evaluate(() => JSON.parse(sessionStorage.getItem('wfh.session.employee.v1')).attendanceStatus), 'already-recorded')
  await employee.reload()
  await expect(employee.getByRole('status')).toContainText('Kamu sudah absen untuk hari ini.')
  await expect(employee.getByRole('button', { name: 'Absensi tercatat', exact: true })).toBeDisabled()
  console.log('PASS attendance state: success/409 survive refresh with disabled submit and matching title; no repeat upload or file persistence; fresh login resets state.')
  console.log('PASS employee: image asset loads, MIME/size/empty/cancel errors, backend rejects fake WebP, real WebP upload, disabled loading, duplicate attendance, mobile')

  const authPage = await context.newPage()
  await authPage.goto('http://127.0.0.1:5183')
  for (const [status, text] of [[401, 'Email atau kata sandi salah.'], [429, 'Terlalu banyak percobaan.'], [503, 'Layanan masuk tidak tersedia.']]) {
    await authPage.route('**/api/login', route => route.fulfill({ status, json: {} }), { times: 1 })
    await login(authPage, 'auth-fixture@example.test', 'old')
    await expect(authPage.getByRole('alert')).toContainText(text)
  }
  await authPage.route('**/api/login', route => route.fulfill({ json: { role: 'EMPLOYEE', accessToken: 'synthetic' } }), { times: 1 })
  await login(authPage, 'auth-fixture@example.test')
  await expect(authPage.getByRole('alert')).toContainText('Akun ini tidak sesuai')
  let releaseLogin
  const loginGate = new Promise(resolve => { releaseLogin = resolve })
  await authPage.route('**/api/login', async route => { await loginGate; await route.fulfill({ status: 401, json: {} }) }, { times: 1 })
  await login(authPage, 'auth-fixture@example.test')
  await expect(authPage.getByRole('button', { name: 'Sedang masuk…' })).toBeDisabled()
  await expect(authPage.getByLabel('Email kerja', { exact: true })).toBeDisabled()
  releaseLogin()
  await expect(authPage.getByRole('alert')).toContainText('Email atau kata sandi salah.')
  const cooldownPage = await context.newPage()
  await cooldownPage.goto('http://127.0.0.1:5184')
  await cooldownPage.route('**/api/login', route => route.fulfill({ status: 429, json: { code: 'EMPLOYEE_LOGIN_COOLDOWN', retryAt: '2026-12-19T01:30:00.000Z' } }), { times: 1 })
  await login(cooldownPage, 'cooldown@example.test')
  await expect(cooldownPage.getByRole('alert')).toContainText('19 Desember 2026 pukul 08.30 WIB')
  await expect(cooldownPage.getByRole('alert')).toContainText('24 jam sejak absensi terakhir')
  console.log('PASS auth UI: 401, 429, service failure, wrong role, legacy password submission and loading states')

  for (const [role, port] of [['HR', 5183], ['employee', 5184]]) {
    const regression = await context.newPage()
    await regression.goto(`http://127.0.0.1:${port}/e2e/session.html`)
    await login(regression, 'same-account@example.test')
    if (role === 'HR') await expect(regression.getByRole('button', { name: 'Muat ulang', exact: true })).toBeEnabled()
    await regression.getByRole('button', { name: 'Tahan request berikutnya', exact: true }).click()
    if (role === 'HR') await regression.getByRole('button', { name: 'Muat ulang', exact: true }).click()
    else {
      await regression.getByLabel('Foto bukti', { exact: true }).setInputFiles({ name: 'test.png', mimeType: 'image/png', buffer: png })
      await regression.getByRole('button', { name: 'Absen hari ini', exact: true }).click()
    }
    await expect(regression.getByRole('button', { name: 'Lepas 401 lama', exact: true })).toBeEnabled()
    await regression.getByRole('button', { name: 'Keluar', exact: true }).click()
    await login(regression, 'same-account@example.test')
    if (role === 'HR') {
      await regression.getByRole('button', { name: 'Riwayat absensi', exact: true }).click()
      await expect(regression.getByRole('button', { name: 'Muat ulang', exact: true })).toBeEnabled()
    }
    await regression.getByRole('button', { name: 'Lepas 401 lama', exact: true }).click()
    await expect(regression.getByRole('button', { name: 'Keluar', exact: true })).toBeVisible()
    await expect(regression.getByLabel('Log regresi sesi')).toContainText('aborted=true')
    const storageKey = `wfh.session.${role === 'HR' ? 'hr' : 'employee'}.v1`
    const storedSequence = await regression.evaluate(key => {
      const saved = JSON.parse(sessionStorage.getItem(key))
      return JSON.parse(atob(saved.accessToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).fixtureSequence
    }, storageKey)
    assert.equal(storedSequence, 2, 'stale 401 must not clear the newer persisted session')
    if (role === 'HR') assert.equal(await regression.evaluate(() => sessionStorage.getItem('wfh.hr.active-tab.v1')), 'attendances', 'stale 401 must preserve the active tab of the new session')
    await regression.getByRole('button', { name: '401 untuk request aktif berikutnya', exact: true }).click()
    if (role === 'HR') await regression.getByRole('button', { name: 'Muat ulang', exact: true }).click()
    else {
      await regression.getByLabel('Foto bukti', { exact: true }).setInputFiles({ name: 'test.png', mimeType: 'image/png', buffer: png })
      await regression.getByRole('button', { name: 'Absen hari ini', exact: true }).click()
    }
    await expect(regression.getByRole('alert')).toContainText('Sesi berakhir')
    assert.equal(await regression.evaluate(key => sessionStorage.getItem(key), storageKey), null)
    if (role === 'HR') {
      assert.equal(await regression.evaluate(() => sessionStorage.getItem('wfh.hr.active-tab.v1')), null)
      await login(regression, 'same-account@example.test')
      await expect(regression.getByRole('button', { name: 'Karyawan', exact: true })).toHaveAttribute('aria-current', 'page')
      await regression.getByRole('button', { name: 'Keluar', exact: true }).click()
    }
    await expect(regression).toHaveTitle(role === 'HR' ? 'HRD Monitoring Dashboard — Masuk HR' : 'WFH Attendance Portal — Masuk karyawan')
    console.log(`PASS ${role}: aborted old request/401 preserves new same-account session, current 401 logs out`)
  }
  assert.deepEqual(errors, [], 'No uncaught browser exceptions')
  console.log(`PASS all browser regressions; no real database/account changes; screenshots in ${output}`)
} finally {
  if (browser) await browser.close()
  for (const fn of cleanup.reverse()) await fn()
}
