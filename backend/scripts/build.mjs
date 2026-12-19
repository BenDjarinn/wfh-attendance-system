import { cpSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
const root = fileURLToPath(new URL('../', import.meta.url));
// Remove compiled application code only; running Prisma DLLs are managed separately.
for (const path of ['dist/apps/', 'dist/libs/']) rmSync(new URL(`../${path}`, import.meta.url), { recursive: true, force: true });
const result = spawnSync(process.execPath, ['node_modules/typescript/bin/tsc'], { cwd: root, stdio: 'inherit' });
if (result.status !== 0) process.exit(result.status ?? 1);
cpSync(new URL('../generated/', import.meta.url), new URL('../dist/generated/', import.meta.url), { recursive: true });
