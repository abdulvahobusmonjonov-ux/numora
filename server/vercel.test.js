// @vitest-environment node
// Simulates the Vercel setup: the handler from server/vercelHandler.js (as used by
// api/index.js), requests in the rewritten form /api?__path=..., and two separate
// function instances sharing one PostgreSQL database (pg-mem, no credentials needed).
import { createServer } from 'node:http'
import { DataType, newDb } from 'pg-mem'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadConfig } from './config.js'
import { createServerApp } from './runtime.js'
import { createVercelHandler, restoreOriginalPath } from './vercelHandler.js'

vi.setConfig({ testTimeout: 60_000 })

const PASSWORD = 'initial-password-123'
const NEW_PASSWORD = 'changed-password-456'
const env = {
  SESSION_SECRET: 'test-secret-that-is-long-enough-for-sessions-0123456789',
  INITIAL_SUPER_ADMIN_USERNAME: 'superadmin',
  INITIAL_SUPER_ADMIN_PASSWORD: PASSWORD,
  DATABASE_URL: 'postgresql://test@localhost/numora',
}

function createMemoryPool() {
  const db = newDb({ noAstCoverageCheck: true })
  db.public.registerFunction({ name: 'pg_advisory_xact_lock', args: [DataType.integer], returns: DataType.text, implementation: () => '' })
  db.public.registerOperator({ operator: '%', left: DataType.integer, right: DataType.integer, returns: DataType.integer, implementation: (a, b) => a % b })
  const { Pool } = db.adapters.createPg()
  return new Pool()
}

let pool, servers

/** One "function instance": its own handler and Express app, sharing the database. */
async function startInstance(extraEnv = {}) {
  const config = loadConfig({ ...env, ...extraEnv })
  const handler = createVercelHandler(async () => (await createServerApp(config, { pool })).app)
  const server = createServer(handler)
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  servers.push(server)
  const base = `http://127.0.0.1:${server.address().port}`
  /** Sends the request as Vercel delivers it after the rewrite: /api?__path=<path>. */
  return async (method, path, { body, cookie, headers = {} } = {}) => {
    const [pathname, query = ''] = path.replace(/^\/api\//, '').split('?')
    const response = await fetch(`${base}/api?__path=${encodeURIComponent(pathname)}${query ? `&${query}` : ''}`, {
      method,
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { cookie } : {}), ...headers },
      body: body ? JSON.stringify(body) : undefined,
    })
    const text = await response.text()
    return { status: response.status, body: text ? JSON.parse(text) : null, setCookie: response.headers.get('set-cookie') }
  }
}

const cookieOf = (response) => response.setCookie?.split(';')[0]

beforeEach(() => {
  pool = createMemoryPool()
  servers = []
})

afterEach(async () => {
  await Promise.all(servers.map((server) => new Promise((resolve) => server.close(resolve))))
  await pool.end()
})

describe('restoreOriginalPath', () => {
  const restored = (url) => {
    const req = { url }
    restoreOriginalPath(req)
    return req.url
  }

  it('rebuilds the original /api path from the rewrite parameter and keeps other query values', () => {
    expect(restored('/api?__path=auth/login')).toBe('/api/auth/login')
    expect(restored('/api?__path=health&x=1')).toBe('/api/health?x=1')
    expect(restored('/api/index?__path=settings/numbers/verify')).toBe('/api/settings/numbers/verify')
  })

  it('keeps an already original path and only strips the parameter', () => {
    expect(restored('/api/auth/login?__path=auth/login')).toBe('/api/auth/login')
    expect(restored('/api/health')).toBe('/api/health')
  })

  it('does not let the parameter escape /api', () => {
    expect(restored('/api?__path=../secret')).toBe('/api')
    expect(restored('/api?__path=a%20b')).toBe('/api')
  })
})

describe('Express API as a Vercel Function on PostgreSQL', () => {
  it('serves the health check and creates the Super Admin once', async () => {
    const api = await startInstance()
    expect(await api('GET', '/api/health')).toMatchObject({ status: 200, body: { status: 'ok', adminConfigured: true } })
    const { rows } = await pool.query('SELECT count(*)::int AS n FROM super_admin')
    expect(rows[0].n).toBe(1)
  })

  it('keeps a login valid across separate instances, and logout ends it everywhere', async () => {
    const a = await startInstance()
    const b = await startInstance()
    const login = await a('POST', '/api/auth/login', { body: { username: 'superadmin', password: PASSWORD } })
    expect(login.status).toBe(200)
    const cookie = cookieOf(login)

    expect(await b('GET', '/api/auth/session', { cookie })).toMatchObject({ status: 200, body: { user: { username: 'superadmin' } } })
    expect((await b('POST', '/api/auth/logout', { cookie })).status).toBe(204)
    expect((await a('GET', '/api/auth/session', { cookie })).status).toBe(401)
  })

  it('changes the password, keeps the current session, and invalidates other sessions on every instance', async () => {
    const a = await startInstance()
    const b = await startInstance()
    const current = cookieOf(await a('POST', '/api/auth/login', { body: { username: 'superadmin', password: PASSWORD } }))
    const other = cookieOf(await b('POST', '/api/auth/login', { body: { username: 'superadmin', password: PASSWORD } }))

    const change = await b('PUT', '/api/settings/credentials', {
      cookie: current,
      body: { username: 'superadmin', currentPassword: PASSWORD, newPassword: NEW_PASSWORD, confirmPassword: NEW_PASSWORD },
    })
    expect(change.status).toBe(200)
    expect((await a('GET', '/api/auth/session', { cookie: current })).status).toBe(200)
    expect((await a('GET', '/api/auth/session', { cookie: other })).status).toBe(401)
    expect((await b('POST', '/api/auth/login', { body: { username: 'superadmin', password: PASSWORD } })).status).toBe(401)
    expect((await b('POST', '/api/auth/login', { body: { username: 'superadmin', password: NEW_PASSWORD } })).status).toBe(200)
  })

  it('saves Number Settings and issues DEMO codes persistently across instances', async () => {
    const a = await startInstance()
    const b = await startInstance()
    const cookie = cookieOf(await a('POST', '/api/auth/login', { body: { username: 'superadmin', password: PASSWORD } }))
    expect((await a('POST', '/api/generator/pair')).body.numbers).toEqual(['DEMO-00078299', 'DEMO-00078300'])
    expect((await b('POST', '/api/generator/pair')).body.numbers).toEqual(['DEMO-00078301', 'DEMO-00078302'])

    const saved = await b('PUT', '/api/settings/numbers', {
      cookie,
      body: { customPrefix: 'TEST-', sequentialSuffix: '00100', password: PASSWORD, confirmPassword: PASSWORD },
    })
    expect(saved).toMatchObject({ status: 200, body: { customPrefix: 'TEST-', startingNumber: 100 } })
    expect((await a('POST', '/api/generator/pair')).body.numbers).toEqual(['TEST-00000100', 'TEST-00000101'])

    const numeric = await a('PUT', '/api/settings/numbers', {
      cookie,
      body: { customPrefix: '866887046', sequentialSuffix: '00100', password: PASSWORD, confirmPassword: PASSWORD },
    })
    expect(numeric.status).toBe(400)
  })

  it('in production sets a Secure, HttpOnly, SameSite=Strict cookie behind the HTTPS proxy', async () => {
    const api = await startInstance({ NODE_ENV: 'production' })
    const login = await api('POST', '/api/auth/login', {
      body: { username: 'superadmin', password: PASSWORD },
      headers: { 'X-Forwarded-Proto': 'https' },
    })
    expect(login.status).toBe(200)
    expect(login.setCookie).toMatch(/HttpOnly/i)
    expect(login.setCookie).toMatch(/Secure/i)
    expect(login.setCookie).toMatch(/SameSite=Strict/i)
  })

  it('returns JSON 404 for unknown API routes and 503 without leaking details when startup fails', async () => {
    const api = await startInstance()
    expect(await api('GET', '/api/nope')).toMatchObject({ status: 404 })

    const failing = createVercelHandler(async () => {
      throw Object.assign(new Error('connect to postgresql://user:SECRETPW@host failed'), { code: 'ECONNREFUSED' })
    })
    const server = createServer(failing)
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    servers.push(server)
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api?__path=health`)
    expect(response.status).toBe(503)
    expect(await response.text()).not.toContain('SECRETPW')
    expect(errors.mock.calls.flat().join(' ')).not.toContain('SECRETPW')
    errors.mockRestore()
  })
})
