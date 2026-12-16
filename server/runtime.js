import { createAdminStore } from './adminStore.js'
import { createApp } from './app.js'
import { ConfigError, validateInitialAdmin } from './config.js'
import { describeDbError, initDatabase } from './db.js'
import { createNumberSettingsStore } from './numberSettingsStore.js'
import { PgSessionStore } from './pgSessionStore.js'
import { createPgAdminStore, createPgNumberSettingsStore } from './pgStores.js'

/**
 * Builds the configured Express app without listening, shared by the local
 * server (server/index.js, which calls app.listen) and the Vercel Function
 * (api/index.js, which only exports a handler).
 *
 * - pool given: PostgreSQL for the admin, Number Settings and sessions.
 *   Tables are created if missing; existing rows are never reset.
 *   importJson: also copy data/*.json into still-empty tables (local server
 *   only; never on Vercel, where those files do not exist).
 * - no pool: JSON files in ./data and in-memory sessions (local development).
 *
 * @returns {Promise<{ app: import('express').Express, location: string, imported: { adminImported: boolean, numberSettingsImported: boolean } }>}
 */
export async function createServerApp(config, { pool, importJson = false } = {}) {
  let store
  let numberSettingsStore
  let sessionStore
  let location
  let imported = { adminImported: false, numberSettingsImported: false }

  if (pool) {
    try {
      imported = await initDatabase(pool, importJson ? { adminFile: config.dataFile, numberSettingsFile: config.numberSettingsFile } : {})
    } catch (error) {
      throw new ConfigError(`Could not initialise the PostgreSQL database (${describeDbError(error)}). Check DATABASE_URL.`)
    }
    store = createPgAdminStore(pool)
    numberSettingsStore = createPgNumberSettingsStore(pool)
    sessionStore = new PgSessionStore(pool)
    location = 'PostgreSQL'
  } else {
    store = createAdminStore(config.dataFile)
    numberSettingsStore = createNumberSettingsStore(config.numberSettingsFile)
    location = config.dataFile
  }

  // First start only: create the Super Admin from INITIAL_SUPER_ADMIN_* if none exists.
  if (!(await store.read())) {
    const { username, password } = validateInitialAdmin(config.initialAdmin)
    if (await store.ensureInitialAdmin(username, password)) {
      console.log(`[auth] Created initial Super Admin "${username}" in ${location}.`)
    }
  }

  const app = createApp({
    store,
    numberSettingsStore,
    sessionStore,
    sessionSecret: config.sessionSecret,
    production: config.production,
    trustProxy: config.trustProxy,
  })
  return { app, location, imported }
}
