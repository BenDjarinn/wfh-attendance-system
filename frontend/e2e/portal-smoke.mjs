// From root. Uses fresh synthetic HR data; existing rows are only read for comparison.
import assert from 'node:assert/strict'
import { readFile, mkdir } from 'node:fs/promises'
import { parseEnv } from 'node:util'
import { randomBytes, createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { join } from 'node:path'
import { artifactDirectory } from './artifact-path.mjs'
const requireBackend = createRequire(new URL('../../backend/package.json', import.meta.url))
const sharp = requireBackend('sharp')
const hrUrl = process.env.PORTAL_HR_URL ?? 'http://127.0.0.1:5173'
const employeeUrl = process.env.PORTAL_EMPLOYEE_URL ?? 'http://127.0.0.1:5174'
if (!process.env.PLAYWRIGHT_DIR) throw new Error('Set PLAYWRIGHT_DIR to installed playwright directory.')
const { chromium } = await import(pathToFileURL(join(process.env.PLAYWRIGHT_DIR, 'index.mjs')).href)
const { expect } = await import(pathToFileURL(join(process.env.PLAYWRIGHT_DIR, 'test.mjs')).href)
const stamp = String(Date.now()), email = `portal.hr.${stamp}@example.test`, password = randomBytes(24).toString('hex')
const output = artifactDirectory('portal-smoke')
await mkdir(output, { recursive: true })
let db, attendanceDb, before
const digest = rows => createHash('sha256').update(JSON.stringify(rows)).digest('hex')
if (!process.env.PORTAL_HR_URL) {
  const env = parseEnv(await readFile('backend/.env', 'utf8'))
  const { PrismaClient } = requireBackend('./dist/generated/hr/index.js')
  const { PrismaClient: AttendanceClient } = requireBackend('./dist/generated/attendance/index.js')
  db = new PrismaClient({ datasources: { db: { url: env.HR_DATABASE_URL } } })
  attendanceDb = new AttendanceClient({ datasources: { db: { url: env.ATTENDANCE_DATABASE_URL } } })
  before = [await db.user.findMany({ orderBy: { id: 'asc' } }), await db.employee.findMany({ orderBy: { id: 'asc' } }), await attendanceDb.attendance.findMany({ orderBy: { id: 'asc' } })]
}
async function api(path, body, token) {
  const response = await fetch(`${hrUrl}/api${path}`, { method: body ? 'POST' : 'GET', headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined })
  return { response, data: await response.json() }
}
const browser = await chromium.launch({ channel: 'msedge', headless: true })
try {
  const context = await browser.newContext({ viewport: { width: 1366, height: 950 } })
  const errors = []
  context.on('page', page => page.on('pageerror', error => errors.push(error.message)))
  const hr = await context.newPage()
  await hr.goto(hrUrl)
  await hr.getByRole('button', { name: 'Daftar akun HRD', exact: true }).click()
  await hr.getByLabel('Email', { exact: true }).fill(email)
  await hr.getByLabel('Kata sandi', { exact: true }).fill(password)
  await hr.getByLabel('Konfirmasi kata sandi').fill(password)
  await hr.getByRole('button', { name: 'Daftar HRD', exact: true }).click()
  await expect(hr.getByRole('status')).toContainText('berhasil dibuat')
  await hr.getByRole('button', { name: 'Masuk HR', exact: true }).click()
  async function login(page, portal) {
    await page.getByLabel('Email kerja', { exact: true }).fill(email)
    await page.getByLabel('Kata sandi', { exact: true }).fill(password)
    const request = page.waitForRequest(request => request.url().endsWith('/api/login'))
    await page.getByRole('button', { name: 'Masuk', exact: true }).click()
    assert.equal((await request).postDataJSON().portal, portal)
  }
  await login(hr, 'hr')
  await expect(hr).toHaveTitle('HRD Monitoring Dashboard — Manajemen Karyawan')
  const storedHr = await hr.evaluate(() => sessionStorage.getItem('wfh.session.hr.v1'))
  assert.ok(storedHr)
  await hr.reload()
  await expect(hr.getByRole('button', { name: 'Keluar', exact: true })).toBeVisible()
  assert.equal(await hr.evaluate(() => sessionStorage.getItem('wfh.session.hr.v1')), storedHr)
  const hrLogin = await api('/login', { email, password, portal: 'hr' })
  assert.equal(hrLogin.response.status, 201)
  const hrToken = hrLogin.data.accessToken
  const accountBeforeProfile = db ? await db.user.findUnique({ where: { email } }) : null
  const employee = await context.newPage()
  await employee.goto(employeeUrl)
  await login(employee, 'employee')
  await expect(employee).toHaveTitle('WFH Attendance Portal — Lengkapi Profil Karyawan')
  await employee.getByRole('button', { name: 'Simpan profil saya', exact: true }).click()
  await expect(employee.locator('#own-fullName-error')).toBeVisible()
  await expect(employee.getByLabel('NIP', { exact: true })).toHaveCount(0)
  await employee.getByLabel('Nama lengkap', { exact: true }).fill('HR Sintetis Portal')
  await employee.getByLabel('Jabatan', { exact: true }).fill('HRD Demo')
  await employee.getByLabel('Tanggal mulai kerja', { exact: true }).fill('2026-01-01')
  await employee.getByLabel('Departemen', { exact: true }).selectOption('HR')
  await employee.setViewportSize({ width: 390, height: 844 })
  assert.ok(await employee.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), 'profile form fits mobile viewport')
  await employee.screenshot({ path: `${output}/hr-own-profile.png`, fullPage: true })
  await employee.setViewportSize({ width: 1366, height: 950 })
  await employee.getByRole('button', { name: 'Simpan profil saya', exact: true }).click()
  await expect(employee.getByLabel('Foto bukti', { exact: true })).toBeVisible()
  await employee.reload()
  await expect(employee.getByLabel('Foto bukti', { exact: true })).toBeVisible()
  await expect(employee.getByRole('heading', { name: 'Lengkapi profil karyawan' })).toHaveCount(0)
  if (db) assert.deepEqual(await db.user.findUnique({ where: { email } }), accountBeforeProfile, 'profile creation leaves account/hash/status/role/timestamps unchanged')
  const employeeList = await api('/employees', undefined, hrToken)
  const own = employeeList.data.items.find(row => row.user.email === email)
  assert.ok(own)
  assert.match(own.nip, /^EMP[0-9]{9}$/)
  assert.equal(own.nip.length, 12)
  const webp = await sharp({ create: { width: 64, height: 64, channels: 3, background: '#6688aa' } }).webp().toBuffer()
  await employee.getByLabel('Foto bukti', { exact: true }).setInputFiles({ name: 'synthetic-hr.webp', mimeType: 'image/webp', buffer: webp })
  await employee.getByRole('button', { name: 'Absen hari ini', exact: true }).click()
  await expect(employee.getByRole('status')).toContainText('Absensi berhasil dicatat.')
  const history = await api('/attendances', undefined, hrToken)
  const submitted = history.data.items.find(row => row.employeeId === own.id)
  assert.ok(submitted)
  await employee.getByRole('button', { name: 'Keluar', exact: true }).click()
  await login(employee, 'employee')
  await expect(employee.getByRole('alert')).toContainText('24 jam sejak absensi terakhir')
  const blocked = await api('/login', { email, password, portal: 'employee' })
  assert.equal(blocked.response.status, 429)
  assert.equal(blocked.data.code, 'EMPLOYEE_LOGIN_COOLDOWN')
  assert.equal(blocked.data.retryAt, new Date(Date.parse(submitted.submittedAt) + 86400000).toISOString())
  assert.ok(Number(blocked.response.headers.get('retry-after')) > 86300)
  for (let i = 0; i < 12; i++) assert.equal((await api('/login', { email, password, portal: 'hr' })).response.status, 201)
  await hr.getByRole('button', { name: 'Keluar', exact: true }).click()
  await login(hr, 'hr')
  await expect(hr).toHaveTitle('HRD Monitoring Dashboard — Manajemen Karyawan')
  await hr.getByRole('button', { name: 'Riwayat absensi', exact: true }).click()
  await hr.getByRole('button', { name: `Buka foto absensi ${submitted.id}`, exact: true }).click()
  await expect(hr.getByAltText(`Bukti absensi nomor ${submitted.id}`)).toBeVisible()
  await employee.screenshot({ path: `${output}/employee-cooldown.png`, fullPage: true })
  await hr.screenshot({ path: `${output}/hr-monitoring-after-own-attendance.png`, fullPage: true })
  assert.deepEqual(errors, [])
  if (db) {
    const after = [await db.user.findMany({ where: { id: { in: before[0].map(row => row.id) } }, orderBy: { id: 'asc' } }), await db.employee.findMany({ where: { id: { in: before[1].map(row => row.id) } }, orderBy: { id: 'asc' } }), await attendanceDb.attendance.findMany({ where: { id: { in: before[2].map(row => row.id) } }, orderBy: { id: 'asc' } })]
    assert.equal(digest(before), digest(after), 'all preexisting rows unchanged')
  }
  console.log(`PASS portal browser (${db ? 'native' : 'Docker'}): new HR account, HR session reload, completed own-profile reload, WebP attendance, employee cooldown, 12+ unrestricted HR logins, private HR monitoring${db ? ', existing rows unchanged' : ''}.`)
} finally { await browser.close(); await db?.$disconnect(); await attendanceDb?.$disconnect() }
