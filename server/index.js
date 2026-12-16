import 'dotenv/config'
import { ConfigError, loadConfig } from './config.js'
import { createPool } from './db.js'
import { createServerApp } from './runtime.js'

/**
 * Local / long-running server (npm run dev, npm start). On Vercel the same app
 * is served by the function in api/index.js instead, without app.listen().
 * PostgreSQL when DATABASE_URL is set; JSON files in ./data otherwise.
 */
let pool
try {
  const config = loadConfig()
  pool = config.databaseUrl ? createPool(config.databaseUrl) : undefined

  // Imports data/admin.json and data/number-settings.json once if the tables are empty (files are only read).
  const { app, location, imported } = await createServerApp(config, { pool, importJson: true })
  if (imported.adminImported) console.log('[db] Imported the existing Super Admin account from JSON.')
  if (imported.numberSettingsImported) console.log('[db] Imported the existing Number Settings from JSON.')

  if (pool) {
    const shutdown = () => pool.end().finally(() => process.exit(0))
    process.once('SIGTERM', shutdown)
    process.once('SIGINT', shutdown)
  }

  app.listen(config.port, config.host, () => {
    console.log(`[auth] API server listening on http://${config.host}:${config.port} (${config.production ? 'production' : 'development'}, storage: ${location === 'PostgreSQL' ? 'PostgreSQL' : 'JSON files'})`)
  })
} catch (error) {
  if (!(error instanceof ConfigError)) throw error
  await pool?.end().catch(() => undefined)
  console.error(`\n[auth] ${error.message}\n       See .env.example and README.md.\n`)
  process.exit(1)
}
