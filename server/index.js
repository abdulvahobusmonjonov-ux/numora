import 'dotenv/config'
import { createAdminStore } from './adminStore.js'
import { createApp } from './app.js'
import { ConfigError, loadConfig, validateInitialAdmin } from './config.js'
import { createPool, describeDbError, initDatabase } from './db.js'
import { createNumberSettingsStore } from './numberSettingsStore.js'
import { createPgAdminStore, createPgNumberSettingsStore } from './pgStores.js'

/** PostgreSQL when DATABASE_URL is set (Render + Neon); JSON files otherwise (local development). */
async function createStores(config) {
  if (!config.databaseUrl) {
    return {
      store: createAdminStore(config.dataFile),
      numberSettingsStore: createNumberSettingsStore(config.numberSettingsFile),
      location: config.dataFile,
    }
  }

  const pool = createPool(config.databaseUrl)
  try {
    // Imports data/admin.json and data/number-settings.json once if the tables are empty (files are only read).
    const { adminImported, numberSettingsImported } = await initDatabase(pool, {
      adminFile: config.dataFile,
      numberSettingsFile: config.numberSettingsFile,
    })
    if (adminImported) console.log('[db] Imported the existing Super Admin account from JSON.')
    if (numberSettingsImported) console.log('[db] Imported the existing Number Settings from JSON.')
  } catch (error) {
    await pool.end().catch(() => undefined)
    throw new ConfigError(`Could not initialise the PostgreSQL database (${describeDbError(error)}). Check DATABASE_URL.`)
  }

  const shutdown = () => pool.end().finally(() => process.exit(0))
  process.once('SIGTERM', shutdown)
  process.once('SIGINT', shutdown)

  return { store: createPgAdminStore(pool), numberSettingsStore: createPgNumberSettingsStore(pool), location: 'PostgreSQL' }
}

try {
  const config = loadConfig()
  const { store, numberSettingsStore, location } = await createStores(config)

  if (!(await store.read())) {
    const { username, password } = validateInitialAdmin(config.initialAdmin)
    await store.ensureInitialAdmin(username, password)
    console.log(`[auth] Created initial Super Admin "${username}" in ${location}.`)
  }

  const app = createApp({
    store,
    numberSettingsStore,
    sessionSecret: config.sessionSecret,
    production: config.production,
    trustProxy: config.trustProxy,
  })

  app.listen(config.port, config.host, () => {
    console.log(`[auth] API server listening on http://${config.host}:${config.port} (${config.production ? 'production' : 'development'}, storage: ${location === 'PostgreSQL' ? 'PostgreSQL' : 'JSON files'})`)
  })
} catch (error) {
  if (!(error instanceof ConfigError)) throw error
  console.error(`\n[auth] ${error.message}\n       See .env.example and README.md.\n`)
  process.exit(1)
}
