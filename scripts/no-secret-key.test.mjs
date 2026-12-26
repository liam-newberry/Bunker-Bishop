import { spawnSync } from 'node:child_process'
import { expect, test } from 'vitest'

// The start of a Tauri update key, as saved and decoded. Split up so this file does not match itself.
const secret = ['dW50cnVzdGVkIGNvbW1lbnQ6IHJzaWduIGVuY3J5cHRlZCBz' + 'ZWNyZXQga2V5', 'rsign encrypted ' + 'secret key', 'RWRT' + 'Y0Iy']

test('no secret update key is in the project, under any file name', () => {
  const found = spawnSync('git', ['grep', '--untracked', '-lF', ...secret.flatMap((s) => ['-e', s])], { encoding: 'utf8' })
  expect(found.stdout, 'These files hold a secret key. Do not commit or push; see RELEASING.md').toBe('')
  expect(found.status, found.stderr).toBe(1) // 1: git searched and found nothing
})
