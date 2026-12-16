import bcrypt from 'bcryptjs'
import express from 'express'
import { rateLimit } from 'express-rate-limit'
import session from 'express-session'
import helmet from 'helmet'
import { BCRYPT_ROUNDS } from './adminStore.js'
import { USERNAME_PATTERN } from './config.js'
import { DEFAULT_NUMBER_SETTINGS, PREFIX_PATTERN, formatTestCode } from './numberSettingsStore.js'

const MIN_PASSWORD_LENGTH = 12
/** bcrypt only uses the first 72 bytes of a password; reject longer ones instead of silently truncating. */
const MAX_PASSWORD_BYTES = 72

// Compared against when the username is wrong, so both failure paths take similar time.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', BCRYPT_ROUNDS)

const publicUser = (admin) => ({ id: admin.id, username: admin.username, role: admin.role })
const isString = (value) => typeof value === 'string'
const passwordTooLong = (value) => Buffer.byteLength(value, 'utf8') > MAX_PASSWORD_BYTES

/**
 * Builds the Express app. Kept separate from the listener so it can be tested.
 * sessionStore: shared session store (PostgreSQL in production / on Vercel); omitted → in-memory (local JSON mode, tests).
 * @param {{ store: ReturnType<import('./adminStore.js').createAdminStore>, numberSettingsStore?: ReturnType<import('./numberSettingsStore.js').createNumberSettingsStore>, sessionStore?: import('express-session').Store, sessionSecret: string, production?: boolean, trustProxy?: number, loginLimit?: number }} options
 */
export function createApp({ store, numberSettingsStore, sessionStore, sessionSecret, production = false, trustProxy = production ? 1 : 0, loginLimit = 5 }) {
  let fallbackNumberSettings = { ...DEFAULT_NUMBER_SETTINGS }
  const numberStore = numberSettingsStore ?? {
    read: async () => ({ ...fallbackNumberSettings }),
    update: async (settings) => (fallbackNumberSettings = { ...settings, nextCursor: settings.startingNumber }),
    reset: async () => (fallbackNumberSettings = { ...DEFAULT_NUMBER_SETTINGS, nextCursor: DEFAULT_NUMBER_SETTINGS.startingNumber }),
    issue: async (count = 2) => {
      if (!Number.isInteger(fallbackNumberSettings.nextCursor)) {
        fallbackNumberSettings.nextCursor = fallbackNumberSettings.startingNumber
      }
      const numbers = []
      let cursor = fallbackNumberSettings.nextCursor
      for (let index = 0; index < count; index += 1) {
        numbers.push(formatTestCode(fallbackNumberSettings.customPrefix, cursor))
        cursor = (cursor + 1) % 100000
      }
      fallbackNumberSettings = { ...fallbackNumberSettings, nextCursor: cursor }
      return { ...fallbackNumberSettings, numbers }
    },
  }

  const app = express()
  // Needed behind Vercel's proxy so req.secure (Secure cookies) and req.ip (rate limiting) are correct.
  if (trustProxy > 0) app.set('trust proxy', trustProxy)

  app.use(helmet())
  app.use(express.json({ limit: '10kb' }))
  app.use(
    session({
      name: 'numora.sid',
      secret: sessionSecret,
      ...(sessionStore ? { store: sessionStore } : {}),
      resave: false,
      saveUninitialized: false,
      rolling: true,
      cookie: {
        httpOnly: true,
        sameSite: 'strict',
        secure: production,
        maxAge: 8 * 60 * 60 * 1000, // 8 hours, renewed on activity
      },
    }),
  )

  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: loginLimit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    message: { error: 'Too many login attempts. Try again in 15 minutes.' },
  })

  const credentialsLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many attempts. Try again in 15 minutes.' },
  })

  /** Loads the signed-in admin from the store; rejects stale or missing sessions. */
  async function requireAuth(req, res, next) {
    try {
      const admin = req.session.userId ? await store.read() : null
      const authVersion = admin ? `${admin.updatedAt}:${admin.passwordHash}` : null
      if (!admin || admin.id !== req.session.userId || req.session.authVersion !== authVersion) {
        if (req.session.userId) {
          return req.session.destroy((error) => {
            if (error) return next(error)
            res.clearCookie('numora.sid', { httpOnly: true, sameSite: 'strict', secure: production })
            res.status(401).json({ error: 'Authentication required.' })
          })
        }
        return res.status(401).json({ error: 'Authentication required.' })
      }
      req.admin = admin
      next()
    } catch (error) {
      next(error)
    }
  }

  function requireSuperAdmin(req, res, next) {
    if (req.admin?.role !== 'super-admin') return res.status(403).json({ error: 'Super Admin access required.' })
    next()
  }

  // Public health check. Also confirms the admin store (JSON file or database) is readable.
  app.get('/api/health', async (_req, res) => {
    try {
      const admin = await store.read()
      res.json({ status: 'ok', adminConfigured: admin !== null })
    } catch {
      res.status(503).json({ status: 'error' })
    }
  })

  app.get('/api/auth/session', requireAuth, (req, res) => {
    res.json({ user: publicUser(req.admin) })
  })

  app.post('/api/auth/login', loginLimiter, async (req, res, next) => {
    try {
      const { username, password } = req.body ?? {}
      if (!isString(username) || !isString(password) || !username.trim() || !password) {
        return res.status(400).json({ error: 'Enter both your username and password.' })
      }
      if (username.length > 64 || passwordTooLong(password)) {
        return res.status(401).json({ error: 'Invalid username or password.' })
      }

      const admin = await store.read()
      const usernameMatches = admin !== null && admin.username === username.trim()
      const passwordMatches = await bcrypt.compare(password, usernameMatches ? admin.passwordHash : DUMMY_HASH)
      if (!usernameMatches || !passwordMatches) {
        return res.status(401).json({ error: 'Invalid username or password.' })
      }

      // New session ID on login prevents session fixation.
      req.session.regenerate((error) => {
        if (error) return next(error)
        req.session.userId = admin.id
        req.session.authVersion = `${admin.updatedAt}:${admin.passwordHash}`
        req.session.save((saveError) => {
          if (saveError) return next(saveError)
          res.json({ user: publicUser(admin) })
        })
      })
    } catch (error) {
      next(error)
    }
  })

  app.post('/api/auth/logout', (req, res, next) => {
    req.session.destroy((error) => {
      if (error) return next(error)
      res.clearCookie('numora.sid', { httpOnly: true, sameSite: 'strict', secure: production })
      res.status(204).end()
    })
  })

  app.put('/api/settings/credentials', credentialsLimiter, requireAuth, requireSuperAdmin, async (req, res, next) => {
    try {
      const { username, currentPassword, newPassword = '', confirmPassword = '' } = req.body ?? {}
      if (![username, currentPassword, newPassword, confirmPassword].every(isString)) {
        return res.status(400).json({ error: 'Invalid request.' })
      }

      const nextUsername = username.trim()
      if (!USERNAME_PATTERN.test(nextUsername)) {
        return res
          .status(400)
          .json({ error: 'Username must be 3–64 characters: letters, numbers, dot, underscore or hyphen.' })
      }
      if (!currentPassword) return res.status(400).json({ error: 'Current password is required.' })
      if (newPassword) {
        if (newPassword.length < MIN_PASSWORD_LENGTH) {
          return res.status(400).json({ error: `New password must be at least ${MIN_PASSWORD_LENGTH} characters.` })
        }
        if (passwordTooLong(newPassword)) {
          return res.status(400).json({ error: 'New password is too long (maximum 72 bytes).' })
        }
        if (newPassword !== confirmPassword) {
          return res.status(400).json({ error: 'New password confirmation does not match.' })
        }
      }

      if (passwordTooLong(currentPassword) || !(await bcrypt.compare(currentPassword, req.admin.passwordHash))) {
        return res.status(401).json({ error: 'Current password is incorrect.' })
      }
      if (newPassword && newPassword === currentPassword) {
        return res.status(400).json({ error: 'New password must be different from the current password.' })
      }
      if (nextUsername === req.admin.username && !newPassword) {
        return res.status(400).json({ error: 'No changes to save.' })
      }

      const changes = { username: nextUsername }
      if (newPassword) changes.passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS)
      const updated = await store.update(changes)
      // Bind sessions to the current credential revision. This refreshes the
      // current session while causing every other session to be rejected.
      req.session.authVersion = `${updated.updatedAt}:${updated.passwordHash}`
      req.session.save((saveError) => {
        if (saveError) return next(saveError)
        res.json({ username: updated.username })
      })
    } catch (error) {
      next(error)
    }
  })

  app.get('/api/settings/numbers', requireAuth, requireSuperAdmin, async (_req, res, next) => {
    try {
      res.json(await numberStore.read())
    } catch (error) {
      next(error)
    }
  })

  app.post('/api/settings/numbers/verify', credentialsLimiter, requireAuth, requireSuperAdmin, async (req, res, next) => {
    try {
      const { password } = req.body ?? {}
      if (!isString(password) || !password) return res.status(400).json({ error: 'Password is required.' })
      if (passwordTooLong(password) || !(await bcrypt.compare(password, req.admin.passwordHash))) {
        return res.status(401).json({ error: 'Password is incorrect.' })
      }
      res.json({ verified: true })
    } catch (error) {
      next(error)
    }
  })

  app.put('/api/settings/numbers', credentialsLimiter, requireAuth, requireSuperAdmin, async (req, res, next) => {
    try {
      const body = req.body ?? {}
      const { password, confirmPassword } = body

      let customPrefix = body.customPrefix
      let sequentialSuffix = body.sequentialSuffix

      // Accept legacy fields from older clients, but the normal UI always sends the new fields.
      if (customPrefix === undefined && isString(body.prefix)) customPrefix = body.prefix
      if (sequentialSuffix === undefined && typeof body.startingNumber === 'number') {
        sequentialSuffix = String(body.startingNumber).padStart(5, '0').slice(-5)
      }

      if (![customPrefix, sequentialSuffix, password, confirmPassword].every(isString)) {
        return res.status(400).json({ error: 'Invalid number settings request.' })
      }

      customPrefix = customPrefix.trim().toUpperCase()
      sequentialSuffix = sequentialSuffix.trim()
      if (!PREFIX_PATTERN.test(customPrefix)) {
        return res.status(400).json({ error: 'Prefix must be 2–12 letters followed by a hyphen, e.g. DEMO-.' })
      }
      if (!/^\d{5}$/.test(sequentialSuffix)) {
        return res.status(400).json({ error: 'Sequential suffix must contain exactly 5 digits.' })
      }
      if (password !== confirmPassword) return res.status(400).json({ error: 'Password confirmation does not match.' })
      if (passwordTooLong(password) || !(await bcrypt.compare(password, req.admin.passwordHash))) {
        return res.status(401).json({ error: 'Password is incorrect.' })
      }

      const settings = {
        customPrefix,
        sequentialSuffix,
        customCode: formatTestCode(customPrefix, Number(sequentialSuffix)),
        startingNumber: Number(sequentialSuffix),
        prefix: customPrefix,
      }
      res.json(await numberStore.update(settings))
    } catch (error) {
      next(error)
    }
  })

  app.post('/api/settings/numbers/reset', credentialsLimiter, requireAuth, requireSuperAdmin, async (req, res, next) => {
    try {
      const { password, confirmPassword } = req.body ?? {}
      if (!isString(password) || !isString(confirmPassword)) return res.status(400).json({ error: 'Invalid reset request.' })
      if (password !== confirmPassword) return res.status(400).json({ error: 'Password confirmation does not match.' })
      if (passwordTooLong(password) || !(await bcrypt.compare(password, req.admin.passwordHash))) {
        return res.status(401).json({ error: 'Password is incorrect.' })
      }
      res.json(await numberStore.reset())
    } catch (error) {
      next(error)
    }
  })

  app.get('/api/settings/numbers/public', async (_req, res, next) => {
    try {
      res.json(await numberStore.read())
    } catch (error) {
      next(error)
    }
  })

  app.post('/api/generator/pair', async (_req, res, next) => {
    try {
      const issued = await numberStore.issue(2)
      res.json({ numbers: issued.numbers, nextCursor: issued.nextCursor })
    } catch (error) {
      next(error)
    }
  })

  // Unknown API routes return JSON, never an HTML page.
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found.' }))

  // eslint-disable-next-line no-unused-vars
  app.use((error, _req, res, _next) => {
    if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON body.' })
    if (error.type === 'entity.too.large') return res.status(413).json({ error: 'Request body too large.' })
    console.error(error)
    res.status(500).json({ error: 'Internal server error.' })
  })

  return app
}
