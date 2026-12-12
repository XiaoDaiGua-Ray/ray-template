import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import {
  copyFile,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { parseEnv } from 'node:util'
import {
  accountProfileSchema,
  accountSessionsSchema,
  loginResultSchema,
  sessionSchema,
  userListSchema,
  userOptionsSchema,
  userSchema,
} from '@ray-template/api-contracts/admin'
import type {
  AccountProfile,
  AccountSessions,
  AdminUser,
  ApiResponse,
  LoginResult,
  UserInput,
  UserList,
} from '@ray-template/api-contracts/admin'
import {
  chartsSchema,
  ordersResultSchema,
  ownerOptionsSchema,
  peopleResultSchema,
  requestFixtureSchema,
  routeDemoPersonSchema,
  routePeopleResultSchema,
  searchOptionsSchema,
} from '@ray-template/api-contracts/demo'
import type { RouteConfig } from '@ray-template/api-contracts/routes'
import { parseApplicationRoutes } from '@ray-template/demo-data'
import { Pool } from 'pg'
import { createClient } from 'redis'
import * as v from 'valibot'
import { createApp } from '../src/app'
import { createDatabase } from '../src/infrastructure/database'
import { signSession } from '../src/modules/auth/jwt'
import { tokenHash } from '../src/modules/auth/password'
import { loadServerConfig } from '../src/platform/index'
import { seedDatabase, setPassword } from '../src/seed'

assert.ok(
  process.env.TEST_DATABASE_URL,
  'Set TEST_DATABASE_URL to a disposable PostgreSQL database before running server integration tests.',
)
assert.ok(
  process.env.TEST_REDIS_URL,
  'Set TEST_REDIS_URL to a disposable Redis instance before running server integration tests.',
)

const suffix = randomBytes(8).toString('hex')
const schema = `ray_test_${suffix}`
const databaseUrl = new URL(process.env.TEST_DATABASE_URL)

databaseUrl.searchParams.set('schema', schema)

const pool = new Pool({
  connectionString: process.env.TEST_DATABASE_URL,
  max: 1,
})
const database = createDatabase(databaseUrl.toString())
const password = `integration-${randomBytes(24).toString('base64url')}`
const browserOrigin = 'http://localhost:9527'
const config = loadServerConfig({
  NODE_ENV: 'test',
  DATABASE_URL: databaseUrl.toString(),
  REDIS_URL: process.env.TEST_REDIS_URL,
  REDIS_KEY_PREFIX: `ray:test:${suffix}`,
  CORS_ORIGINS: browserOrigin,
  JWT_SECRET: randomBytes(32).toString('base64url'),
  PORT: '0',
  SESSION_TTL_SECONDS: '3600',
  LOGIN_RATE_LIMIT_MAX: '100',
  RATE_LIMIT_MAX: '10000',
})
let app: Awaited<ReturnType<typeof createApp>> | null = null
let base = ''
let adminToken = ''
let adminId = ''
let beforeSeedStatus = 0

async function request<T = unknown>(
  path: string,
  options: {
    method?: string
    body?: unknown
    token?: string
    origin?: string
    headers?: Record<string, string>
  } = {},
) {
  const response = await fetch(`${options.origin ?? base}/api/${path}`, {
    method: options.method ?? 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      ...options.headers,
    },
    body: options.body === void 0 ? void 0 : JSON.stringify(options.body),
  })

  return {
    status: response.status,
    headers: response.headers,
    body: (await response.json()) as ApiResponse<T>,
  }
}

async function login(username: string, supplied = password) {
  const result = await request<LoginResult>('admin/auth/login', {
    method: 'POST',
    body: { username, password: supplied },
  })

  assert.equal(result.status, 200)
  v.parse(loginResultSchema, result.body.data)

  return result.body.data
}

const input = (
  username: string,
  extra: Partial<UserInput> = {},
): UserInput => ({
  username,
  email: `${username}@example.com`,
  name: username,
  phone: '',
  departmentId: 'engineering',
  role: 'member',
  status: 'enabled',
  remark: '',
  ...extra,
})

async function create(username: string, extra: Partial<UserInput> = {}) {
  const result = await request<AdminUser>('admin/users', {
    method: 'POST',
    token: adminToken,
    body: input(username, extra),
  })

  assert.equal(result.status, 200)
  v.parse(userSchema, result.body.data)

  return result.body.data
}

before(async () => {
  await pool.query(`CREATE SCHEMA "${schema}"`)
  await pool.query(`SET search_path TO "${schema}"`)
  const directory = new URL('../prisma/migrations/', import.meta.url)
  const migrations = await readdir(directory, { withFileTypes: true })

  for (const migration of migrations
    .filter((entry) => entry.isDirectory())
    .sort((left, right) => left.name.localeCompare(right.name))) {
    await pool.query(
      await readFile(
        new URL(`${migration.name}/migration.sql`, directory),
        'utf8',
      ),
    )
  }

  app = await createApp(config, { logSink: () => {} })
  await app.listen(0, '127.0.0.1')
  base = await app.getUrl()
  beforeSeedStatus = (await request('health/ready')).status
  const seeded = await seedDatabase(database, { username: 'admin', password })

  adminId = seeded.userId
  await database.role.create({
    data: { value: 'no-grants', label: 'No grants' },
  })
  adminToken = (await login('admin')).accessToken
})

after(async () => {
  await app?.close()
  await database.$disconnect()
  await pool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`)
  await pool.end()
  const redis = createClient({
    url: config.redisUrl,
    socket: { connectTimeout: 2000, reconnectStrategy: false },
  })

  redis.on('error', () => {})

  try {
    await redis.connect()
    const keys = await redis.keys(`${config.redisKeyPrefix}:*`)

    if (keys.length) await redis.del(keys)
  } finally {
    if (redis.isOpen) await redis.quit()
  }
})

test('route bootstrap requires authentication and JWTs match the shared session contract', async () => {
  assert.equal(beforeSeedStatus, 503)
  assert.equal((await request('health/ready')).status, 200)
  const routes = await request('admin/route-config', { token: adminToken })

  assert.equal(routes.status, 200)
  parseApplicationRoutes(JSON.stringify(routes.body.data))
  assert.equal((await request('admin/route-config')).status, 401)
  assert.equal((await request('admin/users')).status, 401)
  assert.equal((await request('admin/route-config?view=editor')).status, 401)
  assert.equal(
    (
      await request('admin/auth/login', {
        method: 'POST',
        body: { username: 'admin', password: 'wrong' },
      })
    ).status,
    401,
  )
  const session = await request('admin/auth/session', { token: adminToken })

  v.parse(sessionSchema, session.body.data)
  assert.ok(session.headers.get('x-request-id'))
  const stored = await database.session.findUnique({
    where: { tokenHash: tokenHash(adminToken) },
  })

  assert.ok(stored)
  assert.notEqual(stored.tokenHash, adminToken)
  assert.equal(adminToken.split('.').length, 3)
  const unissued = await signSession(config.jwtSecret, adminId, 3600)

  assert.equal(
    (await request('admin/auth/session', { token: unissued.token })).status,
    401,
  )
  const options = await request('admin/users/options', { token: adminToken })

  v.parse(userOptionsSchema, options.body.data)
})

test('browser sessions hide JWTs from scripts and deny cross-origin writes', async () => {
  const browser = { 'X-Ray-Session': 'cookie', 'Sec-Fetch-Site': 'same-origin' }
  const options = {
    method: 'POST',
    body: { username: 'admin', password },
    headers: { ...browser, Origin: browserOrigin },
  }

  assert.equal(
    (await request('admin/auth/login', { ...options, headers: browser }))
      .status,
    403,
  )
  const secureApp = await createApp(
    { ...config, sessionCookieSecure: true },
    { logSink: () => {} },
  )

  try {
    await secureApp.listen(0, '127.0.0.1')
    const origin = await secureApp.getUrl()
    const result = await request('admin/auth/login', { ...options, origin })

    assert.equal(result.status, 200)
    assert.equal(
      Object.hasOwn(result.body.data as object, 'accessToken'),
      false,
    )
    assert.equal(result.headers.get('cache-control'), 'no-store')
    const cookie = result.headers.get('set-cookie')!

    assert.match(cookie, /^__Host-ray-session=/u)

    for (const flag of ['Path=/', 'HttpOnly', 'Secure', 'SameSite=Strict'])
      assert.ok(cookie.split('; ').includes(flag), flag)

    const headers = { ...options.headers, Cookie: cookie.split(';')[0] }

    assert.equal(
      (await request('admin/auth/session', { origin, headers })).status,
      200,
    )
    assert.equal(
      (
        await request('admin/auth/session', {
          origin,
          headers: { Cookie: headers.Cookie },
        })
      ).status,
      401,
    )
    assert.equal(
      (
        await request('admin/auth/logout', {
          method: 'POST',
          origin,
          headers: { ...headers, 'Sec-Fetch-Site': 'same-site' },
        })
      ).status,
      403,
    )
    assert.equal(
      (await request('admin/auth/session', { origin, headers })).status,
      200,
    )
    const logout = await request('admin/auth/logout', {
      method: 'POST',
      origin,
      headers,
    })

    assert.equal(logout.status, 200)
    assert.match(logout.headers.get('set-cookie')!, /^__Host-ray-session=;/u)
    assert.equal(
      (await request('admin/auth/session', { origin, headers })).status,
      401,
    )
  } finally {
    await secureApp.close()
  }
})

test('only revokes the confirmed other sessions of the current account', async () => {
  const path = 'admin/auth/sessions'
  const revoke = (token: string, revision?: string) =>
    request(path + '/others', {
      token,
      method: 'DELETE',
      headers: revision ? { 'If-Match': `"${revision}"` } : {},
    })

  assert.equal((await request(path)).status, 401)
  assert.equal((await revoke('')).status, 401)
  const owner = await create('session-owner', { role: 'no-grants' })

  await setPassword(database, owner.username, password)
  const current = (await login(owner.username)).accessToken
  const other = (await login(owner.username)).accessToken
  const list = async () => {
    const result = await request<AccountSessions>(path, { token: current })

    assert.equal(result.status, 200)
    assert.equal(result.headers.get('cache-control'), 'no-store')
    assert.ok(result.body.revision)
    assert.equal(result.headers.get('etag'), `"${result.body.revision}"`)
    v.parse(accountSessionsSchema, result.body.data)

    return result.body
  }
  const initial = await list()

  assert.equal(initial.data.others.length, 1)
  assert.equal((await revoke(current)).status, 428)
  assert.equal((await revoke(other, initial.revision)).status, 412)
  const newest = (await login(owner.username)).accessToken

  assert.equal((await revoke(current, initial.revision)).status, 412)
  const changed = await list()

  assert.equal(changed.data.others.length, 2)
  await database.session.update({
    where: { tokenHash: tokenHash(newest) },
    data: { expiresAt: new Date(0) },
  })
  assert.equal((await revoke(current, changed.revision)).status, 412)
  const refreshed = await list()

  assert.equal(refreshed.data.others.length, 1)
  const result = await revoke(current, refreshed.revision)

  assert.equal(result.status, 200)
  assert.deepEqual(result.body.data, { affected: 1 })
  assert.equal((await request(path, { token: other })).status, 401)
  assert.equal((await revoke(other, refreshed.revision)).status, 401)
  assert.equal((await request(path, { token: adminToken })).status, 200)
  const final = await list()

  assert.deepEqual(final.data, { current: initial.data.current, others: [] })
  assert.deepEqual((await revoke(current, final.revision)).body.data, {
    affected: 0,
  })
  assert.equal(
    await database.auditLog.count({
      where: { actorId: owner.id, action: 'auth.sessions.revokeOthers' },
    }),
    1,
  )
})

test('runtime routes respect grants, parent roles, aliases and empty groups', async () => {
  const original = (
    await request<RouteConfig>('admin/route-config?view=editor', {
      token: adminToken,
    })
  ).body.data

  await database.role.create({
    data: {
      value: 'navigation-only',
      label: 'Navigation only',
      permissions: { create: { permissionCode: 'routes:read' } },
    },
  })
  const limited = await create('route-limited', { role: 'navigation-only' })
  const noGrants = await create('route-no-grants', { role: 'no-grants' })

  await setPassword(database, limited.username, password)
  await setPassword(database, noGrants.username, password)
  const limitedToken = (await login(limited.username)).accessToken
  const noGrantsToken = (await login(noGrants.username)).accessToken
  const config: RouteConfig = {
    version: 1,
    routes: [
      {
        path: '/parent-admin',
        meta: { role: ['admin'] },
        children: [
          {
            path: 'page',
            alias: '/private-alias',
            component: 'dashboard',
            meta: {},
          },
        ],
      },
      {
        path: '/all-hidden',
        meta: {},
        children: [
          { path: 'page', component: 'dashboard', meta: { role: ['admin'] } },
        ],
      },
      {
        path: '/only-users',
        meta: {},
        children: [
          { path: 'renamed-users', component: 'system/users', meta: {} },
        ],
      },
      { path: '/redirect-private', redirect: '/private-alias', meta: {} },
      { path: '/chained', redirect: '/redirect-private', meta: {} },
    ],
  }

  try {
    assert.equal(
      (
        await request('admin/route-config', {
          method: 'PUT',
          token: adminToken,
          body: config,
        })
      ).status,
      200,
    )
    assert.deepEqual(
      (await request('admin/route-config', { token: adminToken })).body.data,
      config,
    )
    assert.deepEqual(
      (await request('admin/route-config', { token: limitedToken })).body.data,
      { version: 1, routes: [] },
    )
    assert.deepEqual(
      (await request('admin/route-config', { token: noGrantsToken })).body.data,
      { version: 1, routes: [] },
    )
    assert.equal(
      (await request('admin/route-config?view=editor', { token: limitedToken }))
        .status,
      403,
    )
    assert.equal(
      (await request('admin/users', { token: limitedToken })).status,
      403,
    )

    config.routes[1].children!.push({
      path: 'allowed',
      component: 'dashboard',
      meta: { role: ['navigation-only'] },
    })
    assert.equal(
      (
        await request('admin/route-config', {
          method: 'PUT',
          token: adminToken,
          body: config,
        })
      ).status,
      200,
    )
    assert.deepEqual(
      (await request('admin/route-config', { token: limitedToken })).body.data,
      {
        version: 1,
        routes: [
          { ...config.routes[1], children: [config.routes[1].children![1]] },
        ],
      },
    )
  } finally {
    await request('admin/route-config', {
      method: 'PUT',
      token: adminToken,
      body: original,
    })
  }
})

test('profiles are self-scoped and credential changes revoke every prior session', async () => {
  const user = await create('profile-user', { role: 'no-grants' })
  const setCredential = (token: string, id: string, newPassword: string) =>
    request(`admin/users/${id}/credential`, {
      method: 'PUT',
      token,
      body: { newPassword },
    })
  const loginRequest = (supplied: string) =>
    request<LoginResult>('admin/auth/login', {
      method: 'POST',
      body: { username: user.username, password: supplied },
    })

  assert.equal((await loginRequest(password)).status, 401)
  assert.equal((await setCredential(adminToken, adminId, password)).status, 409)
  assert.equal((await setCredential(adminToken, user.id, 'weak')).status, 400)
  assert.equal((await setCredential(adminToken, user.id, password)).status, 200)
  const first = (await login(user.username)).accessToken
  const second = (await login(user.username)).accessToken
  const profile = await request<AccountProfile>('admin/auth/profile', {
    token: first,
  })

  assert.equal(profile.status, 200)
  assert.equal(v.parse(accountProfileSchema, profile.body.data).id, user.id)
  assert.equal(Object.hasOwn(profile.body.data, 'credential'), false)
  assert.equal((await setCredential(first, adminId, password)).status, 403)

  const patch = (body: unknown) =>
    request<AccountProfile>('admin/auth/profile', {
      method: 'PATCH',
      token: first,
      body,
    })

  assert.equal(
    (await patch({ id: adminId, name: 'Tampered', phone: '', role: 'admin' }))
      .status,
    400,
  )
  const updated = await patch({ name: 'Profile Display', phone: '+86 1234567' })

  assert.equal(updated.status, 200)
  assert.equal(updated.body.data.name, 'Profile Display')
  assert.equal(updated.body.data.role, 'no-grants')
  const change = (
    token: string,
    currentPassword: string,
    newPassword: string,
  ) =>
    request('admin/auth/password', {
      method: 'PATCH',
      token,
      body: { currentPassword, newPassword },
    })

  assert.equal(
    (await change(first, 'incorrect', password + 'a')).body.error?.key,
    'invalidCurrentPassword',
  )
  assert.equal(
    (await change(first, password, password)).body.error?.key,
    'passwordUnchanged',
  )
  const next = [password + 'a', password + 'b']
  const changes = await Promise.all([
    change(first, password, next[0]),
    change(second, password, next[1]),
  ])

  assert.equal(changes.filter(({ status }) => status === 200).length, 1)
  assert.ok(changes.every(({ status }) => [200, 401, 409].includes(status)))

  for (const token of [first, second])
    assert.equal((await request('admin/auth/session', { token })).status, 401)

  assert.equal((await loginRequest(password)).status, 401)
  const renewed = await login(
    user.username,
    next[changes.findIndex(({ status }) => status === 200)],
  )

  assert.equal(renewed.user.name, 'Profile Display')
  assert.equal(
    (await setCredential(adminToken, user.id, password + 'reset')).status,
    200,
  )
  assert.equal(
    (await request('admin/auth/session', { token: renewed.accessToken }))
      .status,
    401,
  )
  const audit = await database.auditLog.findMany({
    where: { actorId: user.id },
  })

  assert.equal(
    audit.filter(({ action }) => action === 'auth.password.change').length,
    1,
  )
  assert.equal(JSON.stringify(audit).includes(password), false)
})

test('external setup verifies Redis and persists the connections used for migration', async () => {
  const fixture = await mkdtemp(join(tmpdir(), 'ray-external-setup-'))
  const file = join(fixture, 'apps/server/.env.local')
  const steps = join(fixture, 'steps')
  const saved =
    '# keep this comment\nRAY_FULLSTACK_SERVICES=compose\nDATABASE_URL=postgresql://localhost/previous\nREDIS_URL=redis://localhost:6379\nADMIN_USERNAME=custom_admin\n'
  const env = { ...process.env }

  delete env.DATABASE_URL
  delete env.REDIS_URL
  const setup = (overrides: NodeJS.ProcessEnv = {}) =>
    spawnSync(
      process.execPath,
      ['scripts/fullstack.mjs', 'setup', '--external'],
      {
        cwd: fixture,
        env: { ...env, ...overrides },
        encoding: 'utf8',
        timeout: 20000,
      },
    )

  try {
    await mkdir(join(fixture, 'scripts'))
    await mkdir(join(fixture, 'apps/server/scripts'), { recursive: true })
    await copyFile(
      new URL('../../../scripts/fullstack.mjs', import.meta.url),
      join(fixture, 'scripts/fullstack.mjs'),
    )
    const probe = new URL('../scripts/check-redis.mjs', import.meta.url)

    await writeFile(
      join(fixture, 'apps/server/scripts/check-redis.mjs'),
      `import ${JSON.stringify(probe.href)}\n`,
    )
    await writeFile(
      join(fixture, 'migrate.mjs'),
      `import { appendFileSync, readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
const saved = parseEnv(readFileSync('apps/server/.env.local', 'utf8'))
if (['DATABASE_URL', 'REDIS_URL'].some((key) => saved[key] !== process.env[key])) process.exit(1)
appendFileSync('steps', 'migrate ')
`,
    )
    await writeFile(
      join(fixture, 'package.json'),
      JSON.stringify({
        private: true,
        scripts: {
          'server:db:migrate': 'node migrate.mjs',
          'server:db:seed': `node -e "require('node:fs').appendFileSync('steps', 'seed ')"`,
        },
      }),
    )
    await writeFile(steps, '')
    const targets = {
      DATABASE_URL: databaseUrl.toString(),
      REDIS_URL: config.redisUrl,
    }
    const invalid = { ...targets, REDIS_URL: 'https://invalid.example' }

    assert.equal(setup(invalid).status, 1)
    await assert.rejects(readFile(file), { code: 'ENOENT' })

    await writeFile(file, saved, { mode: 0o600 })
    assert.equal(setup({ DATABASE_URL: targets.DATABASE_URL }).status, 1)
    const rejected = setup(invalid)

    assert.equal(rejected.status, 1)
    assert.match(rejected.stderr, /Redis check failed/)
    assert.equal(await readFile(file, 'utf8'), saved)
    assert.equal(await readFile(steps, 'utf8'), '')

    assert.equal(setup(targets).status, 0)
    const updated = await readFile(file, 'utf8')
    const settings = parseEnv(updated)

    assert.ok(
      settings.DATABASE_URL === targets.DATABASE_URL &&
        settings.REDIS_URL === targets.REDIS_URL,
    )
    assert.equal(settings.RAY_FULLSTACK_SERVICES, 'external')
    assert.equal(settings.ADMIN_USERNAME, 'custom_admin')
    assert.ok(updated.startsWith('# keep this comment\n'))
    const nextDatabase = new URL(targets.DATABASE_URL)
    const nextRedis = new URL(targets.REDIS_URL)

    nextDatabase.searchParams.set('application_name', 'next-external-setup')
    nextRedis.searchParams.set('connection', 'next-external-setup')

    for (const [key, target] of [
      ['DATABASE_URL', nextDatabase.href],
      ['REDIS_URL', nextRedis.href],
    ]) {
      const result = setup({ [key]: target })

      assert.equal(result.status, 0)
      assert.ok(
        result.stdout.includes(`Updated apps/server/.env.local (${key}).`),
      )
      assert.ok(!result.stdout.includes(target))
      settings[key] = target
      const persisted = parseEnv(await readFile(file, 'utf8'))

      assert.ok(
        Object.keys(settings).every(
          (name) => persisted[name] === settings[name],
        ),
      )
    }

    assert.equal(setup().status, 0)
    assert.equal(await readFile(steps, 'utf8'), 'migrate seed '.repeat(4))
  } finally {
    await rm(fixture, { force: true, recursive: true })
  }
})

test('the development launcher refuses a port already serving backend readiness', async () => {
  const fixture = await mkdtemp(join(tmpdir(), 'ray-launcher-'))

  try {
    await mkdir(join(fixture, 'scripts'))
    await mkdir(join(fixture, 'apps/server'), { recursive: true })
    await writeFile(join(fixture, 'apps/server/.env.local'), '')
    await copyFile(
      new URL('../../../scripts/fullstack.mjs', import.meta.url),
      join(fixture, 'scripts/fullstack.mjs'),
    )
    const port = new URL(base).port
    const result = spawnSync(
      process.execPath,
      ['scripts/fullstack.mjs', 'dev'],
      {
        cwd: fixture,
        env: {
          ...process.env,
          PORT: port,
          ADMIN_DEV_PORT: port === '9527' ? '9528' : '9527',
        },
        encoding: 'utf8',
        timeout: 5000,
      },
    )

    assert.equal(result.status, 1)
    assert.match(result.stderr, /Backend port \d+ is not available/u)
    assert.equal((await fetch(`${base}/api/health/ready`)).status, 200)
  } finally {
    await rm(fixture, { force: true, recursive: true })
  }
})

test('read-only and manager accounts cannot bypass endpoint or role authorization', async () => {
  const reader = await create('reader')
  const manager = await create('manager', { role: 'manager' })

  await setPassword(database, reader.username, password)
  await setPassword(database, manager.username, password)
  const memberToken = (await login('reader')).accessToken
  const managerToken = (await login('manager')).accessToken

  assert.equal(
    (await request('admin/route-config?view=editor', { token: memberToken }))
      .status,
    403,
  )

  assert.equal(
    (
      await request('admin/users', {
        method: 'POST',
        token: memberToken,
        body: input('no-create'),
      })
    ).status,
    403,
  )
  assert.equal(
    (
      await request('admin/users', {
        method: 'POST',
        token: managerToken,
        body: input('no-admin', { role: 'admin' }),
      })
    ).status,
    403,
  )
  assert.equal(
    (
      await request(`admin/users/${adminId}`, {
        method: 'PUT',
        token: managerToken,
        body: input('admin'),
      })
    ).status,
    403,
  )
  assert.equal(
    (
      await request('admin/route-config', {
        method: 'PUT',
        token: memberToken,
        body: { version: 1, routes: [] },
      })
    ).status,
    403,
  )
  const list = await request('admin/users?page=1&pageSize=10', {
    token: memberToken,
  })

  v.parse(userListSchema, list.body.data)
})

test('users:update cannot disable accounts without the separate status grant', async () => {
  await database.role.create({
    data: {
      value: 'user-editor',
      label: 'Editor',
      permissions: {
        create: ['users:read', 'users:update', 'routes:read'].map(
          (permissionCode) => ({ permissionCode }),
        ),
      },
    },
  })
  const editor = await create('user-editor', { role: 'user-editor' })
  const target = await create('user-status-target')

  await setPassword(database, editor.username, password)
  const token = (await login(editor.username)).accessToken
  const update = (status: UserInput['status']) =>
    request<AdminUser>(`admin/users/${target.id}`, {
      method: 'PUT',
      token,
      body: input(target.username, { name: 'Edited', status }),
    })

  assert.equal((await update('disabled')).status, 403)
  assert.equal((await update('enabled')).body.data.name, 'Edited')
  assert.equal(
    (await request<AdminUser>(`admin/users/${target.id}`, { token })).body.data
      .status,
    'enabled',
  )
})

test('creation, case-insensitive uniqueness, filtering and serialization protect credentials', async () => {
  const user = await create('CaseAccount', { departmentId: 'platform' })
  const duplicate = await request('admin/users', {
    method: 'POST',
    token: adminToken,
    body: input('caseaccount'),
  })

  assert.equal(duplicate.status, 409)
  assert.equal(duplicate.body.error?.key, 'duplicateUsername')
  const duplicateEmail = await request('admin/users', {
    method: 'POST',
    token: adminToken,
    body: input('other-name', { email: 'CASEACCOUNT@EXAMPLE.COM' }),
  })

  assert.equal(duplicateEmail.status, 409)
  assert.equal(duplicateEmail.body.error?.key, 'duplicateEmail')
  assert.equal(
    (
      await request('admin/auth/login', {
        method: 'POST',
        body: { username: user.username, password },
      })
    ).status,
    401,
  )
  const listed = await request<{ items: AdminUser[]; total: number }>(
    'admin/users?departmentId=engineering&name=CaseAccount&page=1&pageSize=1',
    { token: adminToken },
  )

  assert.equal(listed.body.data.total, 1)
  assert.equal(listed.body.data.items[0].id, user.id)
  assert.equal(JSON.stringify(listed.body).includes('passwordHash'), false)
  assert.equal(JSON.stringify(listed.body).includes('usernameKey'), false)
  assert.equal(
    (await request('admin/users?page=1&page=2', { token: adminToken })).status,
    400,
  )
  assert.equal(
    (await request('admin/users?pageSize=101', { token: adminToken })).status,
    400,
  )
  assert.equal(
    (await request('admin/users?page=9007199254740992', { token: adminToken }))
      .status,
    400,
  )
})

test('only credential managers see pending passwords for manageable list rows, without changing editor revisions', async () => {
  await database.role.create({
    data: {
      value: 'credential-operator',
      label: 'Credential operator',
      permissions: {
        create: [
          { permissionCode: 'users:read' },
          { permissionCode: 'users:credentials' },
        ],
      },
    },
  })
  const actor = await create('credlist-actor', { role: 'credential-operator' })
  const target = await create('credlist-target', { role: 'no-grants' })
  const reader = await create('credlist-reader')

  await setPassword(database, actor.username, password)
  await setPassword(database, reader.username, password)
  const token = (await login(actor.username)).accessToken
  const readerToken = (await login(reader.username)).accessToken
  const list = async (token: string) => {
    const result = await request<UserList>('admin/users?username=credlist-', {
      token,
    })

    assert.equal(result.status, 200)
    assert.equal(result.body.data.total, 3)
    assert.deepEqual(
      v.parse(userListSchema, result.body.data),
      result.body.data,
    )

    return new Map(result.body.data.items.map((item) => [item.id, item]))
  }
  const before = await list(token)

  assert.deepEqual(before.get(actor.id), actor)
  assert.deepEqual(before.get(reader.id), reader)
  assert.deepEqual(before.get(target.id), {
    ...target,
    credentialPending: true,
  })
  assert.deepEqual((await list(readerToken)).get(target.id), target)
  const path = 'admin/users/' + target.id
  const editor = await request(path, { token })

  assert.deepEqual(editor.body.data, target)
  assert.ok(editor.body.revision)
  const saved = await request(path + '/credential', {
    token,
    method: 'PUT',
    body: { newPassword: password },
  })

  assert.equal(saved.status, 200)
  assert.deepEqual((await list(token)).get(target.id), {
    ...target,
    credentialPending: false,
  })
  const updated = await request(path, { token })

  assert.deepEqual(updated.body.data, target)
  assert.equal(updated.body.revision, editor.body.revision)
})

test('user search treats SQL wildcard and escape characters as literal text', async () => {
  const user = await create('literal_account', { name: '50% \\ Team' })

  await create('literalXaccount', { name: '500 Team' })

  const queries: Record<string, string>[] = [
    { username: 'LITERAL_' },
    { email: 'literal_account@' },
    { name: '50%' },
    { name: '\\' },
  ]

  for (const query of queries) {
    const listed = await request<{ items: AdminUser[]; total: number }>(
      'admin/users?' + new URLSearchParams(query),
      { token: adminToken },
    )

    assert.equal(listed.status, 200)
    assert.equal(listed.body.data.total, 1)
    assert.equal(listed.body.data.items[0].id, user.id)
  }
})

test('batch changes are all-or-none and current account remains protected', async () => {
  const user = await create('batch-target')
  const failedStatus = await request('admin/users/status', {
    method: 'PATCH',
    token: adminToken,
    body: { ids: [user.id, adminId], status: 'disabled' },
  })

  assert.equal(failedStatus.status, 409)
  assert.equal(
    (await database.user.findUniqueOrThrow({ where: { id: user.id } })).status,
    'enabled',
  )
  const failedDelete = await request('admin/users/batch-delete', {
    method: 'POST',
    token: adminToken,
    body: { ids: [user.id, 'missing-user'] },
  })

  assert.equal(failedDelete.status, 404)
  assert.ok(await database.user.findUnique({ where: { id: user.id } }))
  assert.equal(
    (
      await request(`admin/users/${adminId}`, {
        method: 'PUT',
        token: adminToken,
        body: input('admin', { role: 'member' }),
      })
    ).status,
    409,
  )
  const deleted = await request<{ affected: number }>(
    'admin/users/batch-delete',
    { method: 'POST', token: adminToken, body: { ids: [user.id, user.id] } },
  )

  assert.equal(deleted.body.data.affected, 1)
})

test('batch authorization checks every role before changing users, sessions or audits', async () => {
  await database.role.create({
    data: {
      value: 'batch-operator',
      label: 'Operator',
      permissions: {
        create: [
          { permissionCode: 'users:status' },
          { permissionCode: 'users:delete' },
        ],
      },
    },
  })
  const actor = await create('batch-operator', { role: 'batch-operator' })
  const target = await create('batch-permitted', { role: 'no-grants' })
  const protectedUser = await create('batch-protected')

  await setPassword(database, actor.username, password)
  await setPassword(database, target.username, password)
  const token = (await login(actor.username)).accessToken
  const targetToken = (await login(target.username)).accessToken
  const ids = [target.id, protectedUser.id, 'missing-user']
  const deniedStatus = await request('admin/users/status', {
    method: 'PATCH',
    token,
    body: { ids, status: 'disabled' },
  })
  const deniedDelete = await request('admin/users/batch-delete', {
    method: 'POST',
    token,
    body: { ids },
  })

  assert.equal(deniedStatus.status, 403)
  assert.equal(deniedDelete.status, 403)
  assert.equal(
    (await request('admin/auth/session', { token: targetToken })).status,
    200,
  )
  const audit = { where: { actorId: actor.id, resourceId: target.id } }

  assert.equal(await database.auditLog.count(audit), 0)
  const changed = await request<{ affected: number }>('admin/users/status', {
    method: 'PATCH',
    token,
    body: { ids: [target.id, target.id], status: 'disabled' },
  })

  assert.equal(changed.body.data.affected, 1)
  assert.equal(await database.auditLog.count(audit), 1)
  assert.equal(
    (await request('admin/auth/session', { token: targetToken })).status,
    401,
  )
})

test('status and deletion accept a full 500-user batch', async () => {
  const ids = Array.from({ length: 500 }, (_, index) => 'bulk-' + index)

  await database.user.createMany({
    data: ids.map((id) => {
      const user = input(id)

      return { ...user, id, usernameKey: id, emailKey: user.email }
    }),
  })
  const changed = await request<{ affected: number }>('admin/users/status', {
    method: 'PATCH',
    token: adminToken,
    body: { ids, status: 'disabled' },
  })

  assert.equal(changed.status, 200)
  assert.equal(changed.body.data.affected, ids.length)
  const deleted = await request<{ affected: number }>(
    'admin/users/batch-delete',
    {
      method: 'POST',
      token: adminToken,
      body: { ids },
    },
  )

  assert.equal(deleted.status, 200)
  assert.equal(deleted.body.data.affected, ids.length)
})

test('logout, expiry, password reset, disabling and role changes revoke effective access', async () => {
  const user = await create('sessions-user')

  await setPassword(database, user.username, password)
  const first = await login(user.username)

  assert.equal(
    (
      await request('admin/auth/logout', {
        method: 'POST',
        token: first.accessToken,
      })
    ).status,
    200,
  )
  assert.equal(
    (await request('admin/auth/session', { token: first.accessToken })).status,
    401,
  )
  const expired = await login(user.username)

  await database.session.update({
    where: { tokenHash: tokenHash(expired.accessToken) },
    data: { expiresAt: new Date(Date.now() - 1000) },
  })
  assert.equal(
    (await request('admin/auth/session', { token: expired.accessToken }))
      .status,
    401,
  )
  const reset = await login(user.username)
  const nextPassword = `${password}x`

  await setPassword(database, user.username, nextPassword)
  assert.equal(
    (await request('admin/auth/session', { token: reset.accessToken })).status,
    401,
  )
  assert.equal(
    (
      await request('admin/auth/login', {
        method: 'POST',
        body: { username: user.username, password },
      })
    ).status,
    401,
  )
  const active = await login(user.username, nextPassword)

  assert.equal(
    (
      await request('admin/users/status', {
        method: 'PATCH',
        token: adminToken,
        body: { ids: [user.id], status: 'disabled' },
      })
    ).status,
    200,
  )
  assert.equal(
    (await request('admin/auth/session', { token: active.accessToken })).status,
    401,
  )
  await request('admin/users/status', {
    method: 'PATCH',
    token: adminToken,
    body: { ids: [user.id], status: 'enabled' },
  })
  assert.equal(
    (await request('admin/auth/session', { token: active.accessToken })).status,
    401,
  )
  const beforeRoleChange = await login(user.username, nextPassword)
  const changedRole = await request<AdminUser>(`admin/users/${user.id}`, {
    method: 'PUT',
    token: adminToken,
    body: input(user.username, { role: 'no-grants' }),
  })

  assert.equal(changedRole.status, 200)
  assert.equal(
    (
      await request('admin/auth/session', {
        token: beforeRoleChange.accessToken,
      })
    ).status,
    401,
  )
  const downgraded = await login(user.username, nextPassword)

  assert.deepEqual(downgraded.permissions, [])
  assert.equal(
    (await request('admin/users', { token: downgraded.accessToken })).status,
    403,
  )
})

test('route validation prevents unusable startup data and valid changes survive application restart', async () => {
  const before = await request<{ version: number; routes: unknown[] }>(
    'admin/route-config',
    { token: adminToken },
  )
  const bad = await request('admin/route-config', {
    method: 'PUT',
    token: adminToken,
    body: {
      version: 1,
      routes: [{ path: '/unknown', component: 'unknown-view', meta: {} }],
    },
  })

  assert.equal(bad.status, 400)
  assert.deepEqual(
    (await request('admin/route-config', { token: adminToken })).body.data,
    before.body.data,
  )
  const valid = {
    version: 1,
    routes: [
      {
        path: '/dashboard',
        name: 'RDashboard',
        component: 'dashboard',
        meta: { keepAlive: true, noLocalTitle: 'Integration Dashboard' },
      },
    ],
  }

  assert.equal(
    (
      await request('admin/route-config', {
        method: 'PUT',
        token: adminToken,
        body: valid,
      })
    ).status,
    200,
  )
  await app!.close()
  app = await createApp(config, { logSink: () => {} })
  await app.listen(0, '127.0.0.1')
  base = await app.getUrl()
  assert.deepEqual(
    (await request('admin/route-config', { token: adminToken })).body.data,
    valid,
  )
  assert.equal(
    (await request('admin/auth/session', { token: adminToken })).status,
    200,
  )
  await database.user.update({
    where: { id: adminId },
    data: { username: 'renamed-admin', usernameKey: 'renamed-admin' },
  })

  try {
    const seeded = await seedDatabase(database, { username: 'admin', password })

    assert.deepEqual(seeded, { created: false, userId: adminId })
    assert.equal(
      await database.user.count({ where: { usernameKey: 'admin' } }),
      0,
    )
  } finally {
    await database.user.update({
      where: { id: adminId },
      data: { username: 'admin', usernameKey: 'admin' },
    })
  }

  assert.deepEqual(
    (await request('admin/route-config', { token: adminToken })).body.data,
    valid,
  )
  await request('admin/route-config', {
    method: 'PUT',
    token: adminToken,
    body: before.body.data,
  })
  const audit = await database.auditLog.findMany({
    where: { action: 'routes.update' },
  })

  assert.ok(audit.length >= 2)
  assert.ok(
    audit.every((record) => record.actorId === adminId && record.requestId),
  )
  assert.equal(JSON.stringify(audit).includes(password), false)
})

test('enabled demos implement the shared API, cache fixed reads and validate input', async () => {
  const get = async <S extends v.GenericSchema>(path: string, schema: S) => {
    const result = await request(`admin/demo/${path}`)

    assert.equal(result.status, 200)

    return v.parse(schema, result.body.data)
  }
  const post = async <S extends v.GenericSchema>(
    path: string,
    schema: S,
    body: unknown,
  ) => {
    const result = await request(`admin/demo/${path}`, { method: 'POST', body })

    assert.equal(result.status, 200)

    return v.parse(schema, result.body.data)
  }

  await get('request', requestFixtureSchema)
  const charts = await get('charts', chartsSchema)
  const refreshed = await get('charts?refresh=true', chartsSchema)

  assert.deepEqual(charts.days, refreshed.days)
  assert.deepEqual(await get('charts?refresh=false', chartsSchema), charts)
  const people = await get(
    'people?page=2&pageSize=3&sortAge=ascend',
    peopleResultSchema,
  )

  assert.equal(people.items.length, 3)
  assert.ok(people.items[0].age <= people.items[2].age)
  const routePeople = await get(
    'route-people?page=2&pageSize=2',
    routePeopleResultSchema,
  )

  assert.deepEqual(
    routePeople.items.map(({ key }) => key),
    [2, 3],
  )
  assert.deepEqual(
    await get('route-people/2', routeDemoPersonSchema),
    routePeople.items[0],
  )
  const english = await get('search-options?locale=en-US', searchOptionsSchema)
  const chinese = await get('search-options', searchOptionsSchema)

  assert.equal(english.organizations[0].label, 'North')
  assert.equal(chinese.organizations[0].label, '北区')
  assert.deepEqual(
    await post('owners/search', ownerOptionsSchema, {
      orgId: 'north',
      keyword: 'chen',
      locale: 'en-US',
    }),
    [{ label: 'Chen', value: 'n1' }],
  )
  const orders = await post('orders/search', ordersResultSchema, {
    query: { ownerId: 'n1', page: 2, pageSize: 3 },
    locale: 'en-US',
  })

  assert.ok(orders.total > 3)
  assert.equal(orders.items.length, 3)
  assert.ok(orders.items.every(({ owner }) => owner === 'Chen'))
  assert.equal(
    (await request('admin/demo/people?fail=true')).body.error?.key,
    'requestFailed',
  )
  assert.equal((await request('admin/demo/people?fail=yes')).status, 400)
  assert.equal((await request('admin/demo/route-people/999')).status, 404)
  assert.equal(
    (
      await request('admin/demo/orders/search', {
        method: 'POST',
        body: { query: { pageSize: 101 }, locale: 'en-US' },
      })
    ).status,
    400,
  )

  const redis = createClient({ url: config.redisUrl })

  await redis.connect()

  try {
    const digest = createHash('sha256').update('demo:v1:charts').digest('hex')
    const key = `${config.redisKeyPrefix}:cache:${digest}`

    assert.deepEqual(JSON.parse((await redis.get(key))!), charts)
    assert.ok((await redis.ttl(key)) > 0)
  } finally {
    await redis.quit()
  }
})

test('disabling demos hides runtime routes and endpoints without dropping editable routes', async () => {
  const original = (
    await request<RouteConfig>('admin/route-config', { token: adminToken })
  ).body.data
  const full: RouteConfig = {
    ...original,
    routes: [
      ...original.routes,
      {
        path: '/extra-demo',
        component: 'demo/form',
        alias: '/demo-alias',
        meta: {},
      },
      { path: '/go-demo', redirect: '/demo-alias', meta: {} },
      { path: '/go-home', redirect: '/dashboard', meta: {} },
    ],
  }

  assert.equal(
    (
      await request('admin/route-config', {
        method: 'PUT',
        token: adminToken,
        body: full,
      })
    ).status,
    200,
  )
  const disabled = await createApp(
    { ...config, demoEnabled: false },
    { logSink: () => {} },
  )

  try {
    await disabled.listen(0, '127.0.0.1')
    const origin = await disabled.getUrl()
    const runtime = await request<RouteConfig>('admin/route-config', {
      origin,
      token: adminToken,
    })

    assert.equal(runtime.status, 200)
    const effective = parseApplicationRoutes(JSON.stringify(runtime.body.data))

    assert.equal(JSON.stringify(effective).includes('demo/'), false)
    assert.deepEqual(
      effective.routes.map(({ path }) => path),
      ['/dashboard', '/system', '/go-home'],
    )
    assert.equal((await request('admin/demo/charts', { origin })).status, 404)
    assert.equal(
      (await request('admin/route-config?view=editor', { origin })).status,
      401,
    )
    assert.deepEqual(
      (
        await request('admin/route-config?view=editor', {
          origin,
          token: adminToken,
        })
      ).body.data,
      full,
    )
  } finally {
    await disabled.close()
    await request('admin/route-config', {
      method: 'PUT',
      token: adminToken,
      body: original,
    })
  }
})

test('rejects stale user and route editor replacements in their write transactions', async () => {
  const admin = await create('revision-admin', { role: 'admin' })

  await setPassword(database, admin.username, password)
  const otherToken = (await login(admin.username)).accessToken
  const user = await create('revision-target')
  const row = await request<AdminUser>(`admin/users/${user.id}`, {
    token: adminToken,
  })

  assert.ok(row.body.revision)
  const disabled = await request('admin/users/status', {
    method: 'PATCH',
    token: otherToken,
    body: { ids: [user.id], status: 'disabled' },
  })

  assert.equal(disabled.status, 200)
  const stale = await request(`admin/users/${user.id}`, {
    method: 'PUT',
    token: adminToken,
    headers: { 'If-Match': `"${row.body.revision}"` },
    body: { ...row.body.data, name: 'Updated' },
  })

  assert.equal(stale.status, 412)
  assert.equal(
    (await database.user.findUniqueOrThrow({ where: { id: user.id } })).status,
    'disabled',
  )

  const remote = await request<RouteConfig>('admin/route-config?view=editor', {
    token: adminToken,
  })

  assert.ok(remote.body.revision)
  const publish = (config: RouteConfig, token: string) =>
    request('admin/route-config', {
      method: 'PUT',
      token,
      headers: { 'If-Match': `"${remote.body.revision}"` },
      body: config,
    })

  try {
    const results = await Promise.all([
      publish(
        {
          ...remote.body.data,
          routes: [{ path: '/first', component: 'dashboard', meta: {} }],
        },
        adminToken,
      ),
      publish(
        {
          ...remote.body.data,
          routes: [{ path: '/second', component: 'dashboard', meta: {} }],
        },
        otherToken,
      ),
    ])

    assert.deepEqual(results.map((result) => result.status).sort(), [200, 412])
  } finally {
    await request('admin/route-config', {
      method: 'PUT',
      token: adminToken,
      body: remote.body.data,
    })
  }
})
