// @vitest-environment node
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ConfigError, EXAMPLE_PASSWORD, EXAMPLE_SECRET, loadConfig, validateInitialAdmin } from './config.js'

const SECRET = 'x'.repeat(40)

describe('loadConfig', () => {
  it('uses local defaults: 127.0.0.1:3001 and ./data', () => {
    const config = loadConfig({ SESSION_SECRET: SECRET })
    expect(config).toMatchObject({ production: false, port: 3001, host: '127.0.0.1', trustProxy: 0 })
    expect(config.dataFile.endsWith(join('data', 'admin.json'))).toBe(true)
  })

  it('in production uses $PORT, binds 0.0.0.0, trusts one proxy and requires DATA_DIR', () => {
    const config = loadConfig({ NODE_ENV: 'production', PORT: '10000', SESSION_SECRET: SECRET, DATA_DIR: '/var/data' })
    expect(config).toMatchObject({ production: true, port: 10000, host: '0.0.0.0', trustProxy: 1 })
    expect(config.dataFile).toBe(join('/var/data', 'admin.json'))
  })

  it('refuses to run in production without DATABASE_URL or a persistent DATA_DIR', () => {
    expect(() => loadConfig({ NODE_ENV: 'production', SESSION_SECRET: SECRET })).toThrow(/DATABASE_URL or DATA_DIR must be set/)
  })

  it('accepts DATABASE_URL in production without DATA_DIR, and uses JSON files when it is unset', () => {
    const url = 'postgresql://user:pw@example.neon.tech/db?sslmode=require'
    expect(loadConfig({ NODE_ENV: 'production', SESSION_SECRET: SECRET, DATABASE_URL: url }).databaseUrl).toBe(url)
    expect(loadConfig({ SESSION_SECRET: SECRET }).databaseUrl).toBeNull()
  })

  it('rejects an invalid DATABASE_URL without echoing it', () => {
    try {
      loadConfig({ SESSION_SECRET: SECRET, DATABASE_URL: 'mysql://user:secret-pw@host/db' })
      expect.unreachable()
    } catch (error) {
      expect(error).toBeInstanceOf(ConfigError)
      expect(error.message).not.toContain('secret-pw')
    }
  })

  it('rejects missing, short or example session secrets without echoing them', () => {
    for (const value of [undefined, 'short', EXAMPLE_SECRET]) {
      expect(() => loadConfig({ SESSION_SECRET: value })).toThrow(ConfigError)
    }
    try {
      loadConfig({ SESSION_SECRET: 'my-secret-value' })
    } catch (error) {
      expect(error.message).not.toContain('my-secret-value')
    }
  })

  it('validates PORT and TRUST_PROXY', () => {
    expect(() => loadConfig({ SESSION_SECRET: SECRET, PORT: 'abc' })).toThrow(/PORT/)
    expect(() => loadConfig({ SESSION_SECRET: SECRET, TRUST_PROXY: 'yes' })).toThrow(/TRUST_PROXY/)
    expect(loadConfig({ SESSION_SECRET: SECRET, TRUST_PROXY: '2' }).trustProxy).toBe(2)
  })

  it('allows overriding HOST', () => {
    expect(loadConfig({ SESSION_SECRET: SECRET, HOST: '0.0.0.0' }).host).toBe('0.0.0.0')
  })
})

describe('validateInitialAdmin', () => {
  it('accepts valid values and rejects bad or example ones', () => {
    expect(validateInitialAdmin({ username: 'superadmin', password: 'a-strong-password-1' })).toBeTruthy()
    expect(() => validateInitialAdmin({ username: 'x', password: 'a-strong-password-1' })).toThrow(/USERNAME/)
    expect(() => validateInitialAdmin({ username: 'superadmin', password: EXAMPLE_PASSWORD })).toThrow(/PASSWORD/)
    expect(() => validateInitialAdmin({ username: 'superadmin', password: 'short' })).toThrow(/PASSWORD/)
    expect(() => validateInitialAdmin({ username: 'superadmin', password: 'a'.repeat(73) })).toThrow(/72 UTF-8 bytes/)
  })
})
