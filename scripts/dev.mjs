import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const backend = join(root, 'backend');
const vite = join(root, 'frontend/node_modules/vite/bin/vite.js');
const prisma = join(backend, 'node_modules/prisma/build/index.js');
const studioMode = process.argv.includes('--studio');
const normalize = value => value.replaceAll('/', '\\').toLowerCase();
const services = studioMode ? [
  ...[['Studio HR', 'hr', 5555], ['Studio Attendance', 'attendance', 5556]].map(([name, app, port]) => {
    const schema = join(backend, `prisma/${app}/schema.prisma`);
    return { name, port, cwd: backend, entry: prisma, backend: false, schema,
      args: [prisma, 'studio', '--schema', schema, '--port', String(port), '--hostname', '127.0.0.1', '--browser', 'none'] };
  }),
] : [
  ...[['HR', 'hr-service', 3001], ['Attendance', 'attendance-service', 3002], ['Gateway', 'api-gateway', 3000]].map(([name, app, port]) => ({
    name, port, cwd: backend, entry: join(backend, `dist/apps/${app}/src/main.js`), backend: true,
  })),
  ...[['FE HR', 'hr', 5173], ['FE Karyawan', 'employee', 5174]].map(([name, app, port]) => ({
    name, port, cwd: join(root, `frontend/apps/${app}`), entry: vite, backend: false,
  })),
];
const started = [];
let closing = false;
let input;
function stop(code = 0) {
  if (closing) return;
  closing = true;
  input?.close();
  process.stdin.pause();
  process.stdin.unref?.();
  for (const child of started) if (child.exitCode === null) child.kill();
  console.log('\nService yang dimulai shortcut dihentikan. MySQL dan service yang sudah aktif tetap berjalan.');
  process.exitCode = code;
}
process.on('SIGINT', () => stop());
process.on('SIGTERM', () => stop());

function runPowerShell(args) {
  const result = spawnSync('powershell.exe', ['-NoProfile', ...args], { cwd: root, encoding: 'utf8' });
  if (result.error || result.status !== 0) throw new Error('Pemeriksaan/startup Windows gagal. Periksa MySQL dan izin akses proses.');
  return result.stdout.trim();
}
function listening(port) {
  return runPowerShell(['-Command', `if(Get-NetTCPConnection -State Listen -LocalPort ${port} -ErrorAction SilentlyContinue){'yes'}else{'no'}`]) === 'yes';
}
function assertOwner(service) {
  // Never print command lines: they may contain operator-supplied private arguments.
  const data = runPowerShell(['-Command', `$p=Get-NetTCPConnection -State Listen -LocalPort ${service.port} -ErrorAction Stop | Select-Object -First 1; Get-CimInstance Win32_Process -Filter ('ProcessId='+$p.OwningProcess) | Select-Object Name,CommandLine | ConvertTo-Json -Compress`]);
  const owner = JSON.parse(data);
  if (!/^node(?:\.exe)?$/i.test(owner.Name) || !normalize(owner.CommandLine ?? '').includes(normalize(service.entry))) {
    throw new Error(`Port ${service.port} dipakai proses lain atau tidak dapat diverifikasi. Tidak ada proses lama dihentikan.`);
  }
  if (service.schema && (!normalize(owner.CommandLine).includes(normalize(service.schema)) || !/\bstudio\b/.test(owner.CommandLine))) {
    throw new Error(`Studio pada port ${service.port} tidak memakai schema proyek yang diharapkan. Startup dibatalkan.`);
  }
}
async function ready(service) {
  const path = service.backend ? '/health' : '/';
  for (let attempt = 0; attempt < 60 && !closing; attempt++) {
    try {
      const response = await fetch(`http://127.0.0.1:${service.port}${path}`, { signal: AbortSignal.timeout(1000) });
      await response.body?.cancel();
      if (response.ok) return;
    } catch { /* Retry while the child starts. */ }
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  if (!closing) throw new Error(`${service.name} belum siap. Periksa output di atas.`);
}

try {
  if (process.platform !== 'win32') throw new Error('Shortcut ini untuk development Windows. Gunakan Docker pada platform lain.');
  const requiredFiles = studioMode ? [join(backend, '.env'), prisma] : [join(backend, '.env'), join(backend, 'node_modules/typescript/bin/tsc'), vite];
  for (const file of requiredFiles) {
    if (!existsSync(file)) throw new Error('Konfigurasi/dependency belum tersedia. Ikuti setup native pada README terlebih dahulu.');
  }
  for (const service of services) {
    console.log(`Memeriksa ${service.name} (${service.port})…`);
    service.active = await listening(service.port);
    if (service.active) { assertOwner(service); await ready(service); }
  }
  console.log(runPowerShell(['-File', join(root, 'scripts/start-local-mysql.ps1')]));
  if (!studioMode && !services.some(service => service.backend && service.active)) {
    console.log('Membangun backend…');
    const build = spawnSync(process.execPath, ['scripts/build.mjs'], { cwd: backend, stdio: 'inherit' });
    if (build.status !== 0) throw new Error('Build backend gagal; startup dibatalkan.');
  } else if (!studioMode) {
    console.log('Backend yang aktif memakai build saat ini. Perubahan source backend perlu build/restart terpisah.');
  }
  if (closing) throw new Error('Startup dihentikan.');
  for (const service of services) {
    if (closing) break;
    if (service.active) { console.log(`${service.name}: sudah aktif (${service.port}).`); continue; }
    if (await listening(service.port)) throw new Error(`Port ${service.port} berubah selama startup; coba ulang.`);
    if (!existsSync(service.entry)) throw new Error(`Output ${service.name} tidak tersedia. Jalankan build terlebih dahulu.`);
    const args = service.args ?? (service.backend ? ['--env-file=.env', service.entry] : [vite, '--host', '127.0.0.1', '--port', String(service.port), '--strictPort']);
    const child = spawn(process.execPath, args, { cwd: service.cwd, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    started.push(child);
    for (const stream of [child.stdout, child.stderr]) {
      createInterface({ input: stream }).on('line', line => console.log(`[${service.name}] ${line}`));
    }
    child.on('error', () => { console.error(`${service.name} gagal dijalankan.`); stop(1); });
    child.on('exit', () => { if (!closing) { console.error(`${service.name} berhenti; shortcut dihentikan.`); stop(1); } });
    await ready(service);
  }
  if (!closing) {
    console.log(studioMode
      ? '\nSiap: Studio HR http://127.0.0.1:5555 | Studio Attendance http://127.0.0.1:5556'
      : '\nSiap: HR http://127.0.0.1:5173 | Karyawan http://127.0.0.1:5174');
    if (started.length) {
      console.log('Ctrl+C atau ketik q lalu Enter untuk menghentikan service yang dimulai shortcut.');
      input = createInterface({ input: process.stdin });
      input.on('line', line => { if (line.trim().toLowerCase() === 'q') stop(); });
    } else console.log('Semua service sudah berjalan; tidak ada proses baru dibuat.');
  }
} catch (error) {
  console.error(error.message);
  stop(1);
}
