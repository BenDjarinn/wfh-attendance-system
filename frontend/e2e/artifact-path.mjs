import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

export function artifactDirectory(suite) {
  const root = resolve(process.env.E2E_ARTIFACT_DIR || join(tmpdir(), 'wfh-attendance-e2e'))
  return join(root, suite)
}
