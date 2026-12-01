// @vitest-environment node

import { spawnSync } from 'node:child_process'
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

let fixture: string

beforeEach(() => {
  fixture = mkdtempSync(join(tmpdir(), 'ray-lint-fix-'))
  writeFileSync(
    join(fixture, 'eslint.config.mjs'),
    "export default [{ rules: { 'no-var': 'error', 'no-undef': 'error' } }]\n",
  )
})

afterEach(() => rmSync(fixture, { recursive: true, force: true }))

function run(script: string, ...args: string[]) {
  const entry = fileURLToPath(
    new URL(`../../scripts/${script}.mjs`, import.meta.url),
  )

  return spawnSync(process.execPath, [entry, ...args], {
    cwd: fixture,
    encoding: 'utf8',
  })
}

it('limits explicit lint fixes to named files and defaults to the workspace', () => {
  const selected = join(fixture, 'selected file.mjs')
  const sibling = join(fixture, 'sibling.mjs')

  writeFileSync(selected, 'var value=1\n')
  writeFileSync(sibling, 'var value=1\n')

  const scoped = run('lint-fix', '--', selected)

  expect(scoped.status, scoped.stderr).toBe(0)
  expect(readFileSync(selected, 'utf8')).toBe('let value=1\n')
  expect(readFileSync(sibling, 'utf8')).toBe('var value=1\n')

  const workspace = run('lint-fix')

  expect(workspace.status, workspace.stderr).toBe(0)
  expect(readFileSync(sibling, 'utf8')).toBe('let value=1\n')
})

it('formats the selected directory and reports remaining lint errors', () => {
  const scope = join(fixture, 'module')
  const source = join(scope, 'source.mjs')
  const sibling = join(fixture, 'sibling.mjs')

  mkdirSync(scope)
  writeFileSync(source, 'var value=missing\n')
  writeFileSync(sibling, 'var value=1\n')

  const result = run('fix', 'module')

  expect(result.status, result.stderr).toBe(1)
  expect(result.stdout).toContain('no-undef')
  expect(readFileSync(source, 'utf8')).toBe('let value = missing;\n')
  expect(readFileSync(sibling, 'utf8')).toBe('var value=1\n')
})
