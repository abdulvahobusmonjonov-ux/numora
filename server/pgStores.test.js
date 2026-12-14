// @vitest-environment node
// Runs the PostgreSQL storage code against pg-mem (an in-memory Postgres emulator):
// no database server, credentials or network are needed.
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import bcrypt from 'bcryptjs'
import { DataType, newDb } from 'pg-mem'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from './app.js'
import { initDatabase } from './db.js'
import { createPgAdminStore, createPgNumberSettingsStore } from './pgStores.js'

vi.setConfig({ testTimeout: 30_000 })

let dir, pool

function createMemoryPool() {
  // noAstCoverageCheck: pg-mem cannot fully plan a repeated CREATE TABLE IF NOT EXISTS with constraints (real Postgres can).
  const db = newDb({ noAstCoverageCheck: true })
  // pg-mem has no advisory locks; a no-op stands in (a single in-memory client cannot race).
  db.public.registerFunction({ name: 'pg_advisory_xact_lock', args: [DataType.integer], returns: DataType.text, implementation: () => '' })
  // pg-mem lacks the integer modulo operator that real Postgres has.
  db.public.registerOperator({ operator: '%', left: DataType.integer, right: DataType.integer, returns: DataType.integer, implementation: (a, b) => a % b })
  const { Pool } = db.adapters.createPg()
  return new Pool()
}

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'numora-pg-test-'))
  pool = createMemoryPool()
})

afterEach(async () => {
  await pool.end()
  await rm(dir, { recursive: true, force: true })
})

describe('initDatabase', () => {
  it('creates the tables, seeds default number settings, and is safe to run again', async () => {
    expect(await initDatabase(pool)).toEqual({ adminImported: false, numberSettingsImported: false })
    expect(await initDatabase(pool)).toEqual({ adminImported: false, numberSettingsImported: false })
    const { rows } = await pool.query('SELECT count(*)::int AS n FROM number_settings')
    expect(rows[0].n).toBe(1)
  })

  it('imports existing JSON data once, keeps the bcrypt hash, and leaves the files unchanged', async () => {
    const passwordHash = await bcrypt.hash('existing-password-123', 4)
    const admin = { id: 'admin-1', username: 'superadmin', passwordHash, role: 'super-admin', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-02T00:00:00.000Z' }
    const adminFile = join(dir, 'admin.json')
    const numberSettingsFile = join(dir, 'number-settings.json')
    await writeFile(adminFile, JSON.stringify(admin))
    await writeFile(numberSettingsFile, JSON.stringify({ customPrefix: 'DEMO-', sequentialSuffix: '77339', nextCursor: 77373 }))
    const before = [await readFile(adminFile, 'utf8'), await readFile(numberSettingsFile, 'utf8')]

    expect(await initDatabase(pool, { adminFile, numberSettingsFile })).toEqual({ adminImported: true, numberSettingsImported: true })
    expect(await initDatabase(pool, { adminFile, numberSettingsFile })).toEqual({ adminImported: false, numberSettingsImported: false })

    const stored = await createPgAdminStore(pool).read()
    expect(stored).toMatchObject({ id: 'admin-1', username: 'superadmin', passwordHash, role: 'super-admin' })
    expect(await bcrypt.compare('existing-password-123', stored.passwordHash)).toBe(true)
    expect(await createPgNumberSettingsStore(pool).read()).toMatchObject({ customPrefix: '866887046', sequentialSuffix: '77339', nextCursor: 77373 })
    expect([await readFile(adminFile, 'utf8'), await readFile(numberSettingsFile, 'utf8')]).toEqual(before)
  })

  it('refuses to import an admin file without a bcrypt hash', async () => {
    const adminFile = join(dir, 'admin.json')
    await writeFile(adminFile, JSON.stringify({ id: 'x', username: 'superadmin', passwordHash: 'plain-text' }))
    await expect(initDatabase(pool, { adminFile })).rejects.toThrow(/not contain a valid Super Admin/)
  })
})

describe('PostgreSQL admin store', () => {
  it('creates the initial admin once with a bcrypt hash and updates credentials', async () => {
    await initDatabase(pool)
    const store = createPgAdminStore(pool)
    expect(await store.read()).toBeNull()
    expect(await store.ensureInitialAdmin('superadmin', 'initial-password-123')).toBe(true)
    expect(await store.ensureInitialAdmin('other', 'other-password-1234')).toBe(false)

    const admin = await store.read()
    expect(admin.username).toBe('superadmin')
    expect(admin.passwordHash).toMatch(/^\$2[aby]\$12\$/)
    expect(admin.passwordHash).not.toContain('initial-password-123')

    const updated = await store.update({ username: 'renamed' })
    expect(updated).toMatchObject({ id: admin.id, username: 'renamed', passwordHash: admin.passwordHash })
  })
})

describe('Express app on PostgreSQL storage', () => {
  it('logs in, keeps the session, and issues codes', async () => {
    await initDatabase(pool)
    const store = createPgAdminStore(pool)
    await store.ensureInitialAdmin('superadmin', 'initial-password-123')
    const app = createApp({ store, numberSettingsStore: createPgNumberSettingsStore(pool), sessionSecret: 'test-secret-that-is-long-enough-for-sessions-0123456789' })
    const server = app.listen(0, '127.0.0.1')
    await new Promise((resolve) => server.once('listening', resolve))
    const base = `http://127.0.0.1:${server.address().port}`
    try {
      const login = await fetch(`${base}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'superadmin', password: 'initial-password-123' }),
      })
      expect(login.status).toBe(200)
      const cookie = login.headers.get('set-cookie').split(';')[0]
      const session = await fetch(`${base}/api/auth/session`, { headers: { cookie } })
      expect((await session.json()).user.username).toBe('superadmin')
      const pair = await (await fetch(`${base}/api/generator/pair`, { method: 'POST' })).json()
      expect(pair.numbers).toHaveLength(2)
      expect(pair.numbers).toEqual(['86688704678299', '86688704678300'])
    } finally {
      await new Promise((resolve) => server.close(resolve))
    }
  })
})

describe('PostgreSQL number settings store', () => {
  it('issues sequential codes, persists updates, and resets to defaults', async () => {
    await initDatabase(pool)
    const store = createPgNumberSettingsStore(pool)
    await store.update({ customPrefix: '123456789', sequentialSuffix: '99998' })
    expect((await store.issue(2)).numbers).toEqual(['12345678999998', '12345678999999'])
    expect((await store.issue(2)).numbers).toEqual(['12345678900000', '12345678900001'])
    expect((await store.read()).nextCursor).toBe(2)

    const reset = await store.reset()
    expect(await store.read()).toMatchObject({ customPrefix: reset.customPrefix, startingNumber: 78299, nextCursor: 78299 })
  })

  it('migrates a legacy DEMO prefix and retains its persisted cursor', async () => {
    await initDatabase(pool)
    await pool.query(`UPDATE number_settings SET custom_prefix = 'DEMO-', next_cursor = 77357 WHERE slot = 1`)
    await initDatabase(pool)
    const { numbers } = await createPgNumberSettingsStore(pool).issue(2)
    expect(numbers).toEqual(['86688704677357', '86688704677358'])
  })
})
