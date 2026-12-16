// @vitest-environment node
import { DataType, newDb } from 'pg-mem'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { initDatabase } from './db.js'
import { PgSessionStore } from './pgSessionStore.js'

let pool

beforeEach(async () => {
  const db = newDb({ noAstCoverageCheck: true })
  db.public.registerFunction({ name: 'pg_advisory_xact_lock', args: [DataType.integer], returns: DataType.text, implementation: () => '' })
  const { Pool } = db.adapters.createPg()
  pool = new Pool()
  await initDatabase(pool)
})

afterEach(() => pool.end())

const call = (store, method, ...args) =>
  new Promise((resolve, reject) => store[method](...args, (error, value) => (error ? reject(error) : resolve(value))))

const sessionExpiringIn = (ms) => ({ cookie: { expires: new Date(Date.now() + ms).toISOString(), httpOnly: true }, userId: 'admin-1' })

describe('PgSessionStore', () => {
  it('stores, reads, updates and destroys sessions', async () => {
    const store = new PgSessionStore(pool)
    await call(store, 'set', 'sid-1', sessionExpiringIn(60_000))
    expect(await call(store, 'get', 'sid-1')).toMatchObject({ userId: 'admin-1' })

    await call(store, 'set', 'sid-1', { ...sessionExpiringIn(60_000), userId: 'admin-2' })
    expect(await call(store, 'get', 'sid-1')).toMatchObject({ userId: 'admin-2' })

    await call(store, 'destroy', 'sid-1')
    expect(await call(store, 'get', 'sid-1')).toBeNull()
  })

  it('treats expired sessions as missing, extends them on touch, and prunes old rows', async () => {
    const store = new PgSessionStore(pool, { pruneEvery: 1 })
    await call(store, 'set', 'old', sessionExpiringIn(-1_000))
    expect(await call(store, 'get', 'old')).toBeNull()

    await call(store, 'set', 'live', sessionExpiringIn(1_000))
    await call(store, 'touch', 'live', sessionExpiringIn(60_000))
    expect(await call(store, 'get', 'live')).toMatchObject({ userId: 'admin-1' })

    const { rows } = await pool.query('SELECT sid FROM user_sessions ORDER BY sid')
    expect(rows.map((row) => row.sid)).toEqual(['live'])
  })
})
