import { randomUUID } from 'node:crypto'
import bcrypt from 'bcryptjs'
import { BCRYPT_ROUNDS } from './adminStore.js'
import { DEFAULT_NUMBER_SETTINGS, formatTestCode, normalizeNumberSettings } from './numberSettingsStore.js'

/**
 * PostgreSQL versions of createAdminStore and createNumberSettingsStore with
 * the same methods and return shapes, so server/app.js works with either.
 * Tables are created by initDatabase (server/db.js).
 */

const ADMIN_COLUMNS = 'id, username, password_hash, role, created_at, updated_at'
const iso = (value) => (value instanceof Date ? value.toISOString() : String(value))

const toAdmin = (row) =>
  row
    ? {
        id: row.id,
        username: row.username,
        passwordHash: row.password_hash,
        role: row.role,
        createdAt: iso(row.created_at),
        updatedAt: iso(row.updated_at),
      }
    : null

/** Stores the single Super Admin account. Only a bcrypt hash of the password is stored. */
export function createPgAdminStore(pool) {
  async function read() {
    const { rows } = await pool.query(`SELECT ${ADMIN_COLUMNS} FROM super_admin WHERE slot = 1`)
    return toAdmin(rows[0])
  }

  /** Creates the initial Super Admin only if no account exists yet. Returns true if created. */
  async function ensureInitialAdmin(username, password) {
    if (await read()) return false
    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS)
    const { rowCount } = await pool.query(
      `INSERT INTO super_admin (slot, id, username, password_hash, role) VALUES (1, $1, $2, $3, 'super-admin')
       ON CONFLICT (slot) DO NOTHING`,
      [randomUUID(), username, passwordHash],
    )
    return rowCount === 1
  }

  /** Only username and passwordHash can change (as in the JSON store's callers). */
  async function update(changes) {
    const { rows } = await pool.query(
      `UPDATE super_admin
       SET username = COALESCE($1, username), password_hash = COALESCE($2, password_hash), updated_at = now()
       WHERE slot = 1 RETURNING ${ADMIN_COLUMNS}`,
      [changes.username ?? null, changes.passwordHash ?? null],
    )
    if (!rows[0]) throw new Error('Super Admin account does not exist.')
    return toAdmin(rows[0])
  }

  return { read, ensureInitialAdmin, update }
}

const toSettings = (row) =>
  row
    ? normalizeNumberSettings({ customPrefix: row.custom_prefix, sequentialSuffix: row.sequential_suffix, nextCursor: row.next_cursor })
    : { ...DEFAULT_NUMBER_SETTINGS }

/** Number Settings in a single row; the generator cursor is advanced atomically. */
export function createPgNumberSettingsStore(pool) {
  async function save(settings) {
    await pool.query(
      `INSERT INTO number_settings (slot, custom_prefix, sequential_suffix, next_cursor, updated_at)
       VALUES (1, $1, $2, $3, now())
       ON CONFLICT (slot) DO UPDATE SET custom_prefix = EXCLUDED.custom_prefix,
         sequential_suffix = EXCLUDED.sequential_suffix, next_cursor = EXCLUDED.next_cursor, updated_at = now()`,
      [settings.customPrefix, settings.sequentialSuffix, settings.nextCursor],
    )
    return settings
  }

  async function read() {
    const { rows } = await pool.query('SELECT custom_prefix, sequential_suffix, next_cursor FROM number_settings WHERE slot = 1')
    return toSettings(rows[0])
  }

  async function update(settings) {
    const normalized = normalizeNumberSettings({ ...settings, sequentialSuffix: String(settings.sequentialSuffix).padStart(5, '0').slice(-5) })
    normalized.nextCursor = normalized.startingNumber
    return save(normalized)
  }

  async function reset() {
    return save({ ...DEFAULT_NUMBER_SETTINGS, nextCursor: DEFAULT_NUMBER_SETTINGS.startingNumber })
  }

  /** One UPDATE: the row lock makes concurrent requests receive different numbers. */
  async function issue(count = 2) {
    const { rows } = await pool.query(
      `UPDATE number_settings SET next_cursor = (next_cursor + $1::int) % 100000, updated_at = now()
       WHERE slot = 1 RETURNING custom_prefix, sequential_suffix, next_cursor`,
      [count],
    )
    if (!rows[0]) throw new Error('Number settings are not initialised.')
    const updated = toSettings(rows[0])
    const first = (updated.nextCursor - count + 100000) % 100000
    const numbers = Array.from({ length: count }, (_, index) => formatTestCode(updated.customPrefix, (first + index) % 100000))
    return { ...updated, numbers }
  }

  return { read, update, reset, issue }
}
