import 'dotenv/config'
import { createAdminStore } from './adminStore.js'
import { createApp } from './app.js'
import { ConfigError, loadConfig, validateInitialAdmin } from './config.js'
import { createNumberSettingsStore } from './numberSettingsStore.js'

try {
  const config = loadConfig()
  const store = createAdminStore(config.dataFile)
  const numberSettingsStore = createNumberSettingsStore(config.numberSettingsFile)

  if (!(await store.read())) {
    const { username, password } = validateInitialAdmin(config.initialAdmin)
    await store.ensureInitialAdmin(username, password)
    console.log(`[auth] Created initial Super Admin "${username}" in ${config.dataFile}.`)
  }

  const app = createApp({
    store,
    numberSettingsStore,
    sessionSecret: config.sessionSecret,
    production: config.production,
    trustProxy: config.trustProxy,
  })

  app.listen(config.port, config.host, () => {
    console.log(`[auth] API server listening on http://${config.host}:${config.port} (${config.production ? 'production' : 'development'})`)
  })
} catch (error) {
  if (!(error instanceof ConfigError)) throw error
  console.error(`\n[auth] ${error.message}\n       See .env.example and README.md.\n`)
  process.exit(1)
}
