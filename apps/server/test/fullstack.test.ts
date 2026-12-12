import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import type { TestContext } from 'node:test'
import { parseEnv } from 'node:util'

const original =
  '# keep original formatting\r\nRAY_FULLSTACK_SERVICES=compose\r\nDATABASE_URL=postgresql://localhost/previous\r\nREDIS_URL=redis://localhost:6379\r\n'

function failSetup(
  context: TestContext,
  step: 'migrate' | 'seed',
  { first = false, concurrent = false } = {},
) {
  const cwd = mkdtempSync(join(tmpdir(), 'ray-setup-'))

  context.after(() => rmSync(cwd, { force: true, recursive: true }))
  const server = join(cwd, 'apps/server')
  const file = join(server, '.env.local')

  mkdirSync(join(cwd, 'scripts'))
  mkdirSync(join(server, 'scripts'), { recursive: true })
  copyFileSync(
    new URL('../../../scripts/fullstack.mjs', import.meta.url),
    join(cwd, 'scripts/fullstack.mjs'),
  )

  if (!first) writeFileSync(file, original, { mode: 0o600 })

  // 仅测试启动器的文件行为，Redis 检查和迁移命令均在临时项目内替换。
  writeFileSync(join(server, 'scripts/check-redis.mjs'), '')
  writeFileSync(
    join(cwd, 'package.json'),
    JSON.stringify({
      private: true,
      scripts: {
        'server:db:migrate': 'node step.mjs migrate',
        'server:db:seed': 'node step.mjs seed',
      },
    }),
  )
  writeFileSync(
    join(cwd, 'step.mjs'),
    `import { appendFileSync, copyFileSync } from 'node:fs'
if (process.argv[2] === '${step}') {
  const file = 'apps/server/.env.local'
  copyFileSync(file, 'before-failure')
  if (${concurrent}) appendFileSync(file, '# edited concurrently\\n')
  process.exit(1)
}
`,
  )
  const env: NodeJS.ProcessEnv = { ...process.env }

  for (const key of Object.keys(env))
    if (/^(ADMIN_|APP_|JWT_SECRET|POSTGRES_|REDIS_|PORT$)/u.test(key))
      delete env[key]

  const target = {
    DATABASE_URL: 'postgresql://localhost/target',
    REDIS_URL: 'redis://localhost:6380',
  }
  const result = spawnSync(
    process.execPath,
    ['scripts/fullstack.mjs', 'setup', '--external'],
    { cwd, env: { ...env, ...target }, encoding: 'utf8', timeout: 20000 },
  )

  assert.equal(result.status, 1)
  const before = readFileSync(join(cwd, 'before-failure'), 'utf8')
  const after = readFileSync(file, 'utf8')

  assert.ok(parseEnv(before).DATABASE_URL === target.DATABASE_URL)
  assert.ok(!result.stderr.includes(target.DATABASE_URL))
  assert.deepEqual(readdirSync(server).sort(), ['.env.local', 'scripts'])

  if (process.platform !== 'win32')
    assert.equal(statSync(file).mode % 0o1000, 0o600)

  return { before, after, stderr: result.stderr }
}

for (const step of ['migrate', 'seed'] as const) {
  test(`external setup restores the previous settings on ${step} failure`, (context) => {
    const { after, stderr } = failSetup(context, step)

    assert.ok(after === original)
    assert.match(stderr, /Restored the previous/)
  })
}

test('external setup preserves concurrent edits on failure', (context) => {
  const { before, after, stderr } = failSetup(context, 'seed', {
    concurrent: true,
  })

  assert.ok(after === before + '# edited concurrently\n')
  assert.match(stderr, /Could not safely restore/)
})

test('first setup retains generated credentials on failure', (context) => {
  const { before, after } = failSetup(context, 'seed', { first: true })
  const settings = parseEnv(after)

  assert.ok(after === before)
  assert.ok(settings.ADMIN_PASSWORD && settings.JWT_SECRET)
})
