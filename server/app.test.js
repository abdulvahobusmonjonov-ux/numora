// @vitest-environment node
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Real bcrypt at cost 12 (~0.4 s per hash); some tests hash several times.
vi.setConfig({ testTimeout: 30_000 })
import { createAdminStore } from './adminStore.js'
import { createApp } from './app.js'
import { createNumberSettingsStore } from './numberSettingsStore.js'

const SECRET = 'test-secret-that-is-long-enough-for-sessions-0123456789'
const USER = 'superadmin'
const PASSWORD = 'initial-password-123'

let dir, file, servers, numberSettingsFile

/** Starts the app on a random port. Returns a tiny client that keeps the session cookie. */
async function start(options = {}) {
  const store = createAdminStore(file)
  await store.ensureInitialAdmin(USER, PASSWORD)
  const numberSettingsStore = createNumberSettingsStore(numberSettingsFile)
  const app = createApp({ store, numberSettingsStore, sessionSecret: SECRET, ...options })
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s))
  })
  servers.push(server)
  const base = `http://127.0.0.1:${server.address().port}`
  return { base, store, client: () => makeClient(base) }
}

function makeClient(base) {
  let cookie = ''
  const request = async (method, path, body) => {
    const res = await fetch(base + path, {
      method,
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    })
    const setCookie = res.headers.getSetCookie()
    if (setCookie.length) cookie = setCookie.map((c) => c.split(';')[0]).join('; ')
    const text = await res.text()
    return { status: res.status, body: text ? JSON.parse(text) : null, setCookie }
  }
  return {
    request,
    login: (username = USER, password = PASSWORD) => request('POST', '/api/auth/login', { username, password }),
    get cookie() {
      return cookie
    },
    set cookie(value) {
      cookie = value
    },
  }
}

const changeCredentials = (c, body) =>
  c.request('PUT', '/api/settings/credentials', { username: USER, newPassword: '', confirmPassword: '', ...body })

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'numora-auth-'))
  file = join(dir, 'admin.json')
  numberSettingsFile = join(dir, 'number-settings.json')
  servers = []
})

afterEach(async () => {
  await Promise.all(servers.map((s) => new Promise((r) => s.close(r))))
  await rm(dir, { recursive: true, force: true })
})

describe('initial Super Admin', () => {
  it('is created once, stores only a bcrypt hash, and is never overwritten', async () => {
    const store = createAdminStore(file)
    expect(await store.ensureInitialAdmin(USER, PASSWORD)).toBe(true)
    const raw = await readFile(file, 'utf8')
    expect(raw).not.toContain(PASSWORD)
    expect(JSON.parse(raw)).toMatchObject({ username: USER, role: 'super-admin', passwordHash: expect.stringMatching(/^\$2[aby]\$12\$/) })

    expect(await store.ensureInitialAdmin('someone-else', 'another-password-456')).toBe(false)
    expect(JSON.parse(await readFile(file, 'utf8')).username).toBe(USER)
  })
})

describe('login', () => {
  it('succeeds with correct credentials and sets a secure HttpOnly session cookie', async () => {
    const c = (await start()).client()
    const res = await c.login()
    expect(res.status).toBe(200)
    expect(res.body.user).toMatchObject({ username: USER, role: 'super-admin' })
    expect(res.body.user).not.toHaveProperty('passwordHash')
    expect(res.setCookie[0]).toMatch(/numora\.sid=/)
    expect(res.setCookie[0]).toMatch(/HttpOnly/i)
    expect(res.setCookie[0]).toMatch(/SameSite=Strict/i)

    const session = await c.request('GET', '/api/auth/session')
    expect(session.status).toBe(200)
    expect(session.body.user.username).toBe(USER)
  })

  it('rejects a wrong password and an unknown username with the same message', async () => {
    const { client } = await start()
    const wrongPassword = await client().login(USER, 'wrong-password-000')
    const wrongUser = await client().login('nobody', PASSWORD)
    expect(wrongPassword).toMatchObject({ status: 401, body: { error: 'Invalid username or password.' } })
    expect(wrongUser).toMatchObject({ status: 401, body: { error: 'Invalid username or password.' } })
  })

  it('validates the request body', async () => {
    const c = (await start()).client()
    expect((await c.request('POST', '/api/auth/login', { username: '', password: '' })).status).toBe(400)
    expect((await c.request('POST', '/api/auth/login', { username: 123, password: [] })).status).toBe(400)
    const bad = await fetch(`${(await start()).base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{not json',
    })
    expect(bad.status).toBe(400)
  })

  it('issues a new session ID on login (no session fixation)', async () => {
    const c = (await start()).client()
    await c.login()
    const first = c.cookie
    await c.login()
    expect(c.cookie).not.toBe(first)
  })

  it('rate-limits repeated failed logins', async () => {
    const c = (await start({ loginLimit: 3 })).client()
    for (let i = 0; i < 3; i++) expect((await c.login(USER, 'wrong-password-000')).status).toBe(401)
    const blocked = await c.login()
    expect(blocked.status).toBe(429)
    expect(blocked.body.error).toMatch(/Too many login attempts/)
  })
})

describe('health check', () => {
  it('is public and reports ok', async () => {
    const c = (await start()).client()
    expect(await c.request('GET', '/api/health')).toMatchObject({ status: 200, body: { status: 'ok', adminConfigured: true } })
  })

  it('returns 503 when the admin data file cannot be read', async () => {
    const c = (await start()).client()
    await writeFile(file, '{corrupt')
    expect(await c.request('GET', '/api/health')).toMatchObject({ status: 503, body: { status: 'error' } })
  })
})

describe('production cookies behind a proxy', () => {
  const loginWith = (base, headers) =>
    fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify({ username: USER, password: PASSWORD }),
    })

  it('sets a Secure, HttpOnly, SameSite=Strict cookie when the proxy reports HTTPS', async () => {
    const { base } = await start({ production: true, trustProxy: 1 })
    const res = await loginWith(base, { 'X-Forwarded-Proto': 'https' })
    expect(res.status).toBe(200)
    const cookie = res.headers.getSetCookie()[0]
    expect(cookie).toMatch(/numora\.sid=/)
    expect(cookie).toMatch(/; Secure/i)
    expect(cookie).toMatch(/HttpOnly/i)
    expect(cookie).toMatch(/SameSite=Strict/i)
    expect(cookie).not.toMatch(/Domain=/i) // host-only: stays on the Vercel domain via the rewrite
  })

  it('never sends the session cookie over plain HTTP in production', async () => {
    const { base } = await start({ production: true, trustProxy: 1 })
    const res = await loginWith(base, {})
    expect(res.headers.getSetCookie()).toEqual([])
  })
})

describe('protected endpoints', () => {
  it('reject requests without a session', async () => {
    const c = (await start()).client()
    expect((await c.request('GET', '/api/auth/session')).status).toBe(401)
    expect((await changeCredentials(c, { currentPassword: PASSWORD, username: 'hacker' })).status).toBe(401)
  })

  it('reject a forged session cookie', async () => {
    const c = (await start()).client()
    c.cookie = 'numora.sid=s%3Aforged.signature'
    expect((await c.request('GET', '/api/auth/session')).status).toBe(401)
  })

  it('return JSON 404 for unknown API routes', async () => {
    const c = (await start()).client()
    expect(await c.request('GET', '/api/nope')).toMatchObject({ status: 404, body: { error: 'Not found.' } })
  })
})

describe('logout', () => {
  it('ends the session', async () => {
    const c = (await start()).client()
    await c.login()
    const sessionCookie = c.cookie
    expect((await c.request('POST', '/api/auth/logout')).status).toBe(204)

    c.cookie = sessionCookie // replaying the old cookie must not work
    expect((await c.request('GET', '/api/auth/session')).status).toBe(401)
  })
})

describe('settings', () => {
  it('changes the username', async () => {
    const { client } = await start()
    const c = client()
    await c.login()
    const res = await changeCredentials(c, { username: 'chief-admin', currentPassword: PASSWORD })
    expect(res).toMatchObject({ status: 200, body: { username: 'chief-admin' } })
    expect((await c.request('GET', '/api/auth/session')).body.user.username).toBe('chief-admin')

    expect((await client().login(USER, PASSWORD)).status).toBe(401)
    expect((await client().login('chief-admin', PASSWORD)).status).toBe(200)
  })

  it('changes the password and rejects the old one afterwards', async () => {
    const { client } = await start()
    const c = client()
    await c.login()
    const res = await changeCredentials(c, {
      currentPassword: PASSWORD,
      newPassword: 'brand-new-password-456',
      confirmPassword: 'brand-new-password-456',
    })
    expect(res.status).toBe(200)
    expect(await readFile(file, 'utf8')).not.toContain('brand-new-password-456')

    expect((await client().login(USER, PASSWORD)).status).toBe(401)
    expect((await client().login(USER, 'brand-new-password-456')).status).toBe(200)
  })

  it('invalidates other sessions after changing the password but keeps the changing session active', async () => {
    const { client } = await start()
    const changingSession = client()
    const otherSession = client()
    await changingSession.login()
    await otherSession.login()

    const res = await changeCredentials(changingSession, {
      currentPassword: PASSWORD,
      newPassword: 'new-secure-password-789',
      confirmPassword: 'new-secure-password-789',
    })
    expect(res.status).toBe(200)
    expect((await changingSession.request('GET', '/api/auth/session')).status).toBe(200)
    expect((await otherSession.request('GET', '/api/auth/session')).status).toBe(401)
    expect((await client().login(USER, 'new-secure-password-789')).status).toBe(200)
  })

  it('requires the correct current password', async () => {
    const c = (await start()).client()
    await c.login()
    const res = await changeCredentials(c, { username: 'other', currentPassword: 'wrong-password-000' })
    expect(res).toMatchObject({ status: 401, body: { error: 'Current password is incorrect.' } })
  })

  it('validates new values', async () => {
    const c = (await start()).client()
    await c.login()
    const cases = [
      [{ username: 'x', currentPassword: PASSWORD }, /Username must be/],
      [{ username: 'bad name!', currentPassword: PASSWORD }, /Username must be/],
      [{ currentPassword: PASSWORD, newPassword: 'short', confirmPassword: 'short' }, /at least 12/],
      [{ currentPassword: PASSWORD, newPassword: 'long-enough-pass-1', confirmPassword: 'different-pass-2' }, /does not match/],
      [{ currentPassword: PASSWORD, newPassword: 'a'.repeat(73), confirmPassword: 'a'.repeat(73) }, /too long/],
      [{ currentPassword: PASSWORD, newPassword: PASSWORD, confirmPassword: PASSWORD }, /must be different/],
      [{ currentPassword: PASSWORD }, /No changes/],
    ]
    for (const [body, message] of cases) {
      const res = await changeCredentials(c, body)
      expect(res.status).toBe(400)
      expect(res.body.error).toMatch(message)
    }
  })

  it('is limited to the Super Admin role', async () => {
    const c = (await start()).client()
    await c.login()
    const admin = JSON.parse(await readFile(file, 'utf8'))
    await writeFile(file, JSON.stringify({ ...admin, role: 'viewer' }))
    const res = await changeCredentials(c, { username: 'other', currentPassword: PASSWORD })
    expect(res).toMatchObject({ status: 403, body: { error: 'Super Admin access required.' } })
  })
})

describe('persistence', () => {
  it('keeps changed credentials after the server restarts', async () => {
    const first = await start()
    const c = first.client()
    await c.login()
    await changeCredentials(c, {
      username: 'chief-admin',
      currentPassword: PASSWORD,
      newPassword: 'brand-new-password-456',
      confirmPassword: 'brand-new-password-456',
    })
    await Promise.all(servers.splice(0).map((s) => new Promise((r) => s.close(r))))

    // "Restart": a fresh app on the same data file; the initial env credentials must not reset it.
    const second = await start()
    expect((await second.client().login(USER, PASSWORD)).status).toBe(401)
    expect((await second.client().login('chief-admin', 'brand-new-password-456')).status).toBe(200)
  })
})

describe('number settings', () => {
  it('requires Super Admin authentication', async () => {
    const c = (await start()).client()
    expect((await c.request('GET', '/api/settings/numbers')).status).toBe(401)
  })

  it('verifies the password and saves numeric test settings', async () => {
    const c = (await start()).client()
    await c.login()
    expect((await c.request('POST', '/api/settings/numbers/verify', { password: 'wrong-password' })).status).toBe(401)
    expect((await c.request('POST', '/api/settings/numbers/verify', { password: PASSWORD })).status).toBe(200)

    const saved = await c.request('PUT', '/api/settings/numbers', {
      customPrefix: '866887046',
      sequentialSuffix: '78299',
      password: PASSWORD,
      confirmPassword: PASSWORD,
    })
    expect(saved).toMatchObject({ status: 200, body: { customCode: '86688704678299', startingNumber: 78299, prefix: '866887046' } })
    expect((await c.request('GET', '/api/settings/numbers')).body).toMatchObject(saved.body)
  })

  it('validates number settings and password confirmation', async () => {
    const c = (await start()).client()
    await c.login()
    const invalid = await c.request('PUT', '/api/settings/numbers', {
      customCode: 'NOT A CODE', startingNumber: -1, prefix: 'X', password: PASSWORD, confirmPassword: 'different',
    })
    expect(invalid.status).toBe(400)

    const mismatch = await c.request('PUT', '/api/settings/numbers', {
      customPrefix: '866887046', sequentialSuffix: '78299', password: PASSWORD, confirmPassword: 'different',
    })
    expect(mismatch.status).toBe(400)

    const numericPrefix = await c.request('PUT', '/api/settings/numbers', {
      customPrefix: '866887046', sequentialSuffix: '78299', password: PASSWORD, confirmPassword: PASSWORD,
    })
    expect(numericPrefix).toMatchObject({ status: 200, body: { customCode: '86688704678299' } })
  })

  it('migrates the legacy DEMO- prefix and keeps the cursor', async () => {
    await writeFile(numberSettingsFile, JSON.stringify({ customPrefix: 'DEMO-', sequentialSuffix: '77339', nextCursor: 77357 }))
    const c = (await start()).client()
    const pair = await c.request('POST', '/api/generator/pair')
    expect(pair.body.numbers).toEqual(['86688704677357', '86688704677358'])
    expect(JSON.parse(await readFile(numberSettingsFile, 'utf8')).customPrefix).toBe('866887046')
  })

  it('issues sequential numbers from the saved starting value', async () => {
    const c = (await start()).client()
    await c.login()
    await c.request('PUT', '/api/settings/numbers', {
      customPrefix: '866887046', sequentialSuffix: '78299', password: PASSWORD, confirmPassword: PASSWORD,
    })
    const first = await c.request('POST', '/api/generator/pair')
    const second = await c.request('POST', '/api/generator/pair')
    expect(first.body.numbers).toEqual(['86688704678299', '86688704678300'])
    expect(second.body.numbers).toEqual(['86688704678301', '86688704678302'])
  })

  it('persists number settings and resets them to defaults', async () => {
    const c = (await start()).client()
    await c.login()
    await c.request('PUT', '/api/settings/numbers', {
      customPrefix: '866887046', sequentialSuffix: '79000', password: PASSWORD, confirmPassword: PASSWORD,
    })
    expect(JSON.parse(await readFile(numberSettingsFile, 'utf8')).startingNumber).toBe(79000)

    const reset = await c.request('POST', '/api/settings/numbers/reset', { password: PASSWORD, confirmPassword: PASSWORD })
    expect(reset).toMatchObject({ status: 200, body: { customCode: '86688704678299', startingNumber: 78299, prefix: '866887046' } })
  })
})
