import { readFile } from 'node:fs/promises'
import pg from 'pg'
import { DEFAULT_NUMBER_SETTINGS, normalizeNumberSettings, PREFIX_PATTERN } from './numberSettingsStore.js'

/**
 * PostgreSQL (e.g. Neon) storage setup.
 *
 * The connection string comes only from DATABASE_URL and is never logged:
 * errors are reported by code, not by message, because driver messages can
 * contain the host name or user.
 */

/** Arbitrary constant: serialises schema setup when two instances start at once (e.g. during a redeploy). */
const INIT_LOCK_ID = 7_314_002

export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS super_admin (
    slot          smallint PRIMARY KEY DEFAULT 1 CHECK (slot = 1),
    id            text NOT NULL,
    username      text NOT NULL,
    password_hash text NOT NULL,
    role          text NOT NULL DEFAULT 'super-admin',
    created_at    timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS number_settings (
    slot              smallint PRIMARY KEY DEFAULT 1 CHECK (slot = 1),
    custom_prefix     text NOT NULL,
    sequential_suffix text NOT NULL,
    next_cursor       integer NOT NULL CHECK (next_cursor >= 0 AND next_cursor < 100000),
    updated_at        timestamptz NOT NULL DEFAULT now()
  )`,
  // Login sessions (server/pgSessionStore.js), shared by all server / Vercel Function instances.
  `CREATE TABLE IF NOT EXISTS user_sessions (
    sid    text PRIMARY KEY,
    sess   text NOT NULL,
    expire timestamptz NOT NULL
  )`,
  'CREATE INDEX IF NOT EXISTS user_sessions_expire_idx ON user_sessions (expire)',
]

/** Returns a short, credential-free description of a database error. */
export const describeDbError = (error) => error?.code || error?.name || 'unknown error'

/**
 * Creates a connection pool. TLS with certificate verification is used for
 * every non-local host unless the URL sets its own sslmode (Neon URLs include
 * sslmode=require).
 *
 * serverless (Vercel Functions): every instance has its own pool, so keep it
 * small and close idle connections quickly (Vercel suggests a short idle
 * timeout such as five seconds; see api/index.js for attachDatabasePool).
 */
export function createPool(databaseUrl, { serverless = false } = {}) {
  const { hostname, searchParams } = new URL(databaseUrl)
  const local = ['localhost', '127.0.0.1', '::1'].includes(hostname)
  const pool = new pg.Pool({
    connectionString: databaseUrl,
    ssl: local || searchParams.has('sslmode') ? undefined : { rejectUnauthorized: true },
    max: serverless ? 3 : 5,
    idleTimeoutMillis: serverless ? 5_000 : 30_000,
    connectionTimeoutMillis: 10_000,
  })
  // Without a listener an idle-connection error would crash the process.
  pool.on('error', (error) => console.error(`[db] Idle connection error (${describeDbError(error)}).`))
  return pool
}

async function readJsonFile(file) {
  if (!file) return null
  try {
    return JSON.parse(await readFile(file, 'utf8'))
  } catch (error) {
    if (error.code === 'ENOENT') return null
    throw new Error(`Could not read ${file} for migration (${error.code || error.name}).`)
  }
}

const BCRYPT_HASH = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/

/**
 * Creates the tables and fills them once. Safe to run on every start and
 * from `npm run db:migrate`: existing rows are never overwritten, and the JSON
 * files are only read, never changed or deleted.
 *
 * - super_admin: imported from adminFile (bcrypt hash copied as-is) if the
 *   table is empty; otherwise left for ensureInitialAdmin.
 * - number_settings: imported from numberSettingsFile if the table is empty,
 *   otherwise seeded with the defaults.
 *
 * @returns {{ adminImported: boolean, numberSettingsImported: boolean }}
 */
export async function initDatabase(pool, { adminFile, numberSettingsFile } = {}) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query('SELECT pg_advisory_xact_lock($1)', [INIT_LOCK_ID])
    for (const statement of SCHEMA) await client.query(statement)

    let adminImported = false
    const { rowCount: adminRows } = await client.query('SELECT 1 FROM super_admin WHERE slot = 1')
    if (adminRows === 0) {
      const admin = await readJsonFile(adminFile)
      if (admin) {
        if (typeof admin.id !== 'string' || typeof admin.username !== 'string' || !BCRYPT_HASH.test(admin.passwordHash ?? '')) {
          throw new Error(`${adminFile} does not contain a valid Super Admin record; nothing was imported.`)
        }
        const now = new Date().toISOString()
        const result = await client.query(
          `INSERT INTO super_admin (slot, id, username, password_hash, role, created_at, updated_at)
           VALUES (1, $1, $2, $3, $4, $5, $6) ON CONFLICT (slot) DO NOTHING`,
          [admin.id, admin.username, admin.passwordHash, admin.role || 'super-admin', admin.createdAt || now, admin.updatedAt || now],
        )
        adminImported = result.rowCount === 1
      }
    }

    let numberSettingsImported = false
    const { rowCount: settingsRows } = await client.query('SELECT 1 FROM number_settings WHERE slot = 1')
    if (settingsRows === 0) {
      const saved = await readJsonFile(numberSettingsFile)
      const settings = saved ? normalizeNumberSettings(saved) : { ...DEFAULT_NUMBER_SETTINGS }
      const result = await client.query(
        `INSERT INTO number_settings (slot, custom_prefix, sequential_suffix, next_cursor)
         VALUES (1, $1, $2, $3) ON CONFLICT (slot) DO NOTHING`,
        [settings.customPrefix, settings.sequentialSuffix, settings.nextCursor],
      )
      numberSettingsImported = Boolean(saved) && result.rowCount === 1
    }

    // Replace any non-fictional (e.g. numeric) prefix with DEMO- without resetting the saved suffix or cursor.
    const { rows: savedSettings } = await client.query('SELECT custom_prefix FROM number_settings WHERE slot = 1')
    if (savedSettings[0] && !PREFIX_PATTERN.test(savedSettings[0].custom_prefix)) {
      await client.query('UPDATE number_settings SET custom_prefix = $1, updated_at = now() WHERE slot = 1', [DEFAULT_NUMBER_SETTINGS.customPrefix])
    }

    await client.query('COMMIT')
    return { adminImported, numberSettingsImported }
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined)
    throw error
  } finally {
    client.release()
  }
}
