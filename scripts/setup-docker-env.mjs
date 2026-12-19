import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
const destination = new URL('../.env', import.meta.url);
if (existsSync(destination)) {
  console.log('.env already exists; nothing changed.');
} else {
  const secrets = new Set(['MYSQL_ROOT_PASSWORD', 'HR_DB_PASSWORD', 'ATTENDANCE_DB_PASSWORD', 'JWT_SECRET', 'INTERNAL_API_KEY', 'DEMO_HR_PASSWORD', 'DEMO_EMPLOYEE_PASSWORD']);
  const contents = readFileSync(new URL('../.env.example', import.meta.url), 'utf8').split(/\r?\n/).map(line => {
    const name = line.split('=')[0];
    return secrets.has(name) ? `${name}=${randomBytes(32).toString('hex')}` : line;
  }).join('\n');
  writeFileSync(destination, contents, { flag: 'wx', mode: 0o600 });
  console.log('Created private root .env with random secrets. Demo credentials can be read there locally; do not commit/share it.');
}
