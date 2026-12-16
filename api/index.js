/**
 * Vercel Function serving the whole Express API (/api/*).
 *
 * vercel.json rewrites every /api/<path> request here; the static Vite
 * frontend in dist/ is served by Vercel directly. There is no app.listen():
 * Vercel calls the exported handler per request. The Express app, the
 * PostgreSQL pool and the tables are set up on the first request of each
 * function instance and reused afterwards.
 */
import { attachDatabasePool } from '@vercel/functions'
import { ConfigError, loadConfig } from '../server/config.js'
import { createPool } from '../server/db.js'
import { createServerApp } from '../server/runtime.js'
import { createVercelHandler } from '../server/vercelHandler.js'

export default createVercelHandler(async () => {
  // Production and Preview deployments are HTTPS behind Vercel's proxy: Secure cookies and one trusted proxy hop.
  // `vercel dev` (VERCEL_ENV=development) runs over plain HTTP locally, so it keeps development settings.
  const production = process.env.VERCEL_ENV !== 'development'
  const config = loadConfig({ ...process.env, NODE_ENV: production ? 'production' : 'development' })
  if (!config.databaseUrl) throw new ConfigError('DATABASE_URL must be set in the Vercel project settings.')

  const pool = createPool(config.databaseUrl, { serverless: true })
  // Official Vercel guidance: lets the pool close idle connections before the instance is suspended.
  attachDatabasePool(pool)

  // No JSON import here: Vercel has no data/*.json files, and existing database rows are never overwritten.
  const { app } = await createServerApp(config, { pool, importJson: false })
  return app
})
