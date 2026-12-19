// Run from root after Compose and demo seed. Creates one synthetic employee/attendance.
import assert from 'node:assert/strict'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { parseEnv } from 'node:util'
import { randomBytes } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { artifactDirectory } from './artifact-path.mjs'
const sharp = createRequire(new URL('../../backend/package.json', import.meta.url))('sharp')

if (!process.env.PLAYWRIGHT_DIR) throw new Error('Set PLAYWRIGHT_DIR to an installed Playwright package.')
const { chromium } = await import(pathToFileURL(join(process.env.PLAYWRIGHT_DIR, 'index.mjs')).href)
const { expect } = await import(pathToFileURL(join(process.env.PLAYWRIGHT_DIR, 'test.mjs')).href)
const env = parseEnv(await readFile('.env', 'utf8'))
const hrUrl = `http://127.0.0.1:${env.HR_WEB_PORT || 8080}`
const employeeUrl = `http://127.0.0.1:${env.EMPLOYEE_WEB_PORT || 8081}`
const password = randomBytes(24).toString('hex')
const stamp = String(Date.now())
const email = `docker.smoke.${stamp}@example.test`
const output = artifactDirectory('docker-smoke')
await mkdir(output, { recursive: true })
const browser = await chromium.launch({ channel: 'msedge', headless: true })
try {
  const context = await browser.newContext({ viewport: { width: 1366, height: 950 } })
  const errors = []
  context.on('page', page => page.on('pageerror', error => errors.push(error.message)))
  const apiLogin = await fetch(`${hrUrl}/api/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: env.DEMO_HR_EMAIL, password: env.DEMO_HR_PASSWORD }) })
  assert.equal(apiLogin.status, 201)
  const { accessToken } = await apiLogin.json()
  const created = await fetch(`${hrUrl}/api/employees`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${accessToken}` }, body: JSON.stringify({ email, password, fullName: 'Synthetic Docker Browser', department: 'QA', jobTitle: 'Pengujian Sintetis', joinDate: '2026-12-18' }) })
  assert.equal(created.status, 201)
  const createdEmployee = await created.json()
  assert.match(createdEmployee.nip, /^EMP[0-9]{9}$/)
  async function login(page, accountEmail, accountPassword) {
    await page.getByLabel('Email kerja', { exact: true }).fill(accountEmail)
    await page.getByLabel('Kata sandi', { exact: true }).fill(accountPassword)
    await page.getByRole('button', { name: 'Masuk', exact: true }).click()
  }
  const hr = await context.newPage()
  await hr.goto(hrUrl)
  await login(hr, env.DEMO_HR_EMAIL, env.DEMO_HR_PASSWORD)
  await expect(hr).toHaveTitle('HRD Monitoring Dashboard — Manajemen Karyawan')
  const employee = await context.newPage()
  await employee.goto(employeeUrl)
  await login(employee, email, password)
  await expect(employee.getByLabel('Foto bukti', { exact: true })).toBeVisible()
  const png = await sharp({ create: { width: 64, height: 64, channels: 3, background: '#6688aa' } }).png().toBuffer()
  await employee.getByLabel('Foto bukti', { exact: true }).setInputFiles({ name: 'synthetic-docker.png', mimeType: 'image/png', buffer: png })
  const submission = employee.waitForResponse(response => response.url().endsWith('/api/attendances') && response.request().method() === 'POST')
  await employee.getByRole('button', { name: 'Absen hari ini', exact: true }).click()
  const submitted = await submission
  assert.equal(submitted.status(), 201)
  await expect(employee.getByRole('status')).toContainText('Absensi berhasil dicatat.')
  const history = await fetch(`${hrUrl}/api/attendances`, { headers: { authorization: `Bearer ${accessToken}` } })
  assert.equal(history.status, 200)
  const attendance = (await history.json()).items.find(row => row.employeeId === createdEmployee.id)
  assert.ok(attendance, 'successful browser upload is persisted in MySQL')
  await employee.getByRole('button', { name: 'Keluar', exact: true }).click()
  const cooldown = employee.waitForResponse(response => response.url().endsWith('/api/login'))
  await login(employee, email, password)
  const blocked = await cooldown
  assert.equal(blocked.status(), 429)
  assert.ok(Number(blocked.headers()['retry-after']) > 86300)
  await expect(employee.getByRole('alert')).toContainText('24 jam sejak absensi terakhir')
  await employee.screenshot({ path: `${output}/employee-cooldown.png`, fullPage: true })
  await hr.getByRole('button', { name: 'Riwayat absensi', exact: true }).click()
  await hr.getByRole('button', { name: `Buka foto absensi ${attendance.id}`, exact: true }).click()
  const photo = hr.getByAltText(`Bukti absensi nomor ${attendance.id}`)
  await expect(photo).toBeVisible()
  assert.ok(await photo.evaluate(image => image.complete && image.naturalWidth > 0))
  await hr.screenshot({ path: `${output}/hr-private-photo.png`, fullPage: true })
  assert.deepEqual(errors, [])
  await writeFile(`${output}/result.json`, JSON.stringify({ employeeId: createdEmployee.id, attendanceId: attendance.id, submittedAt: attendance.submittedAt }))
  console.log('PASS Docker browser: HR + employee login, profile creation, PNG upload, private photo via Nginx, logout/relogin cooldown 429 + Retry-After + WIB UI. One synthetic employee and attendance added.')
} finally { await browser.close() }
