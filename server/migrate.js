/**
 * One-time import of the local JSON data into PostgreSQL (e.g. Neon):
 *
 *   PowerShell:  $env:DATABASE_URL = '<Neon connection string>'; npm run db:migrate
 *
 * Creates the tables if needed and copies data/admin.json (bcrypt hash only)
 * and data/number-settings.json into empty tables. Safe to run repeatedly:
 * existing rows are never overwritten and the JSON files are never changed.
 * Nothing secret is printed.
 */
import 'dotenv/config'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createPool, describeDbError, initDatabase } from './db.js'

const databaseUrl = process.env.DATABASE_URL?.trim()
if (!databaseUrl) {
  console.error('[db] DATABASE_URL is not set. Set it in this shell only (not in .env), then run npm run db:migrate again.')
  process.exit(1)
}

const dataDirectory = process.env.DATA_DIR || fileURLToPath(new URL('../data', import.meta.url))
let pool
try {
  pool = createPool(databaseUrl)
  const result = await initDatabase(pool, {
    adminFile: join(dataDirectory, 'admin.json'),
    numberSettingsFile: join(dataDirectory, 'number-settings.json'),
  })
  console.log('[db] Tables are ready.')
  console.log(`[db] Super Admin: ${result.adminImported ? 'imported from admin.json' : 'not imported (already in the database, or no admin.json)'}.`)
  console.log(`[db] Number Settings: ${result.numberSettingsImported ? 'imported from number-settings.json' : 'not imported (already in the database, or no number-settings.json)'}.`)
} catch (error) {
  // Driver errors are reported by code only; our own validation messages contain no secrets.
  const reason = error.code === 'ERR_INVALID_URL' ? 'DATABASE_URL is not a valid URL' : error.code ? describeDbError(error) : error.message
  console.error(`[db] Migration failed (${reason}). Nothing was changed.`)
  process.exitCode = 1
} finally {
  await pool?.end().catch(() => undefined)
}
