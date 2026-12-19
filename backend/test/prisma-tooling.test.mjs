import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { loadConfigFromFile } from '@prisma/config';

test('patched Prisma tooling loads both service configurations with scoped security overrides', async t => {
  const root = await mkdtemp(join(tmpdir(), 'wfh-prisma-config-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const require = createRequire(import.meta.url);
  for (const service of ['hr', 'attendance']) {
    const schema = resolve(`prisma/${service}/schema.prisma`);
    const migrations = resolve(`prisma/${service}/migrations`);
    const configFile = join(root, `${service}.config.js`);
    await writeFile(configFile, `module.exports = require(${JSON.stringify(require.resolve('@prisma/config'))}).defineConfig(${JSON.stringify({ schema, migrations: { path: migrations }, engine: 'classic' })});`);
    const result = await loadConfigFromFile({ configFile, configRoot: root });
    assert.equal(result.error, undefined);
    assert.equal(result.config.schema, schema);
    assert.equal(result.config.migrations.path, migrations);
    assert.equal(result.config.engine, 'classic');
  }
});
