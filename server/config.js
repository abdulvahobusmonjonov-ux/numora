import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const EXAMPLE_PASSWORD = 'change-this-password-123'
export const EXAMPLE_SECRET = 'replace-with-a-long-random-local-secret'
export const USERNAME_PATTERN = /^[A-Za-z0-9._-]{3,64}$/
const MAX_PASSWORD_BYTES = 72

const LOCAL_DATA_DIR = fileURLToPath(new URL('../data', import.meta.url))

export class ConfigError extends Error {}

/**
 * Reads and validates server settings from environment variables.
 * Never includes secrets in error messages.
 *
 * Local development: 127.0.0.1:3001, data in ./data.
 * Production (NODE_ENV=production, e.g. Render): 0.0.0.0:$PORT, and either
 * DATABASE_URL (PostgreSQL, e.g. Neon) or DATA_DIR (persistent disk) is required
 * so the admin account is never written to an ephemeral filesystem by accident.
 * When DATABASE_URL is set it is used for storage; otherwise JSON files in DATA_DIR / ./data.
 */
export function loadConfig(env = process.env) {
  const production = env.NODE_ENV === 'production'

  const port = Number(env.PORT || 3001)
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new ConfigError(`PORT "${env.PORT}" is not a valid port.`)

  const host = env.HOST || (production ? '0.0.0.0' : '127.0.0.1')

  const secret = env.SESSION_SECRET
  if (!secret || secret === EXAMPLE_SECRET || secret.length < 32) {
    throw new ConfigError('SESSION_SECRET must be set to a random value of at least 32 characters.')
  }

  const databaseUrl = env.DATABASE_URL?.trim() || null
  if (databaseUrl) {
    let protocol = ''
    try {
      protocol = new URL(databaseUrl).protocol
    } catch {
      // reported below without echoing the value
    }
    if (protocol !== 'postgres:' && protocol !== 'postgresql:') {
      throw new ConfigError('DATABASE_URL must be a postgres:// or postgresql:// connection string.')
    }
  }

  if (production && !databaseUrl && !env.DATA_DIR) {
    throw new ConfigError(
      'DATABASE_URL or DATA_DIR must be set in production: DATABASE_URL for PostgreSQL (e.g. Neon), ' +
        'or DATA_DIR for a persistent disk. Without either, the Super Admin account would be lost or reset on every restart and redeploy.',
    )
  }
  const dataDirectory = env.DATA_DIR || LOCAL_DATA_DIR
  const dataFile = join(dataDirectory, 'admin.json')
  const numberSettingsFile = join(dataDirectory, 'number-settings.json')

  // Trusted reverse-proxy hops. 1 = Render's load balancer only (safe default; see README "Proxy hops").
  let trustProxy = production ? 1 : 0
  if (env.TRUST_PROXY !== undefined && env.TRUST_PROXY !== '') {
    trustProxy = Number(env.TRUST_PROXY)
    if (!Number.isInteger(trustProxy) || trustProxy < 0 || trustProxy > 10) {
      throw new ConfigError(`TRUST_PROXY "${env.TRUST_PROXY}" must be a whole number of proxy hops (0–10).`)
    }
  }

  return {
    production,
    port,
    host,
    sessionSecret: secret,
    databaseUrl,
    dataFile,
    numberSettingsFile,
    trustProxy,
    initialAdmin: { username: env.INITIAL_SUPER_ADMIN_USERNAME?.trim(), password: env.INITIAL_SUPER_ADMIN_PASSWORD },
  }
}

/** Validates the initial Super Admin settings; only needed when no account exists yet. */
export function validateInitialAdmin({ username, password }) {
  if (!username || !USERNAME_PATTERN.test(username)) {
    throw new ConfigError('INITIAL_SUPER_ADMIN_USERNAME must be 3–64 characters: letters, numbers, dot, underscore or hyphen.')
  }
  if (!password || password === EXAMPLE_PASSWORD || password.length < 12) {
    throw new ConfigError('INITIAL_SUPER_ADMIN_PASSWORD must be set to your own password of at least 12 characters.')
  }
  if (Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES) {
    throw new ConfigError('INITIAL_SUPER_ADMIN_PASSWORD must be no more than 72 UTF-8 bytes.')
  }
  return { username, password }
}
