import session from 'express-session'

/**
 * express-session store in PostgreSQL (table user_sessions, created by
 * initDatabase in server/db.js).
 *
 * Needed on Vercel: each function instance has its own memory, so the default
 * MemoryStore would lose the login between requests served by different
 * instances. Sessions here are shared by every instance and survive restarts.
 * Only the session data express-session keeps (user id, credential version,
 * cookie settings) is stored; never a password.
 */

const DEFAULT_TTL_MS = 8 * 60 * 60 * 1000

const expiryOf = (sess) => {
  const expires = sess?.cookie?.expires ? new Date(sess.cookie.expires) : null
  return expires && !Number.isNaN(expires.getTime()) ? expires : new Date(Date.now() + DEFAULT_TTL_MS)
}

export class PgSessionStore extends session.Store {
  /** @param {import('pg').Pool} pool @param {{ pruneEvery?: number }} [options] */
  constructor(pool, { pruneEvery = 50 } = {}) {
    super()
    this.pool = pool
    this.pruneEvery = pruneEvery
    this.writes = 0
  }

  get(sid, callback) {
    this.pool
      .query('SELECT sess FROM user_sessions WHERE sid = $1 AND expire > $2', [sid, new Date()])
      .then(({ rows }) => callback(null, rows[0] ? JSON.parse(rows[0].sess) : null))
      .catch(callback)
  }

  set(sid, sess, callback = () => {}) {
    this.pool
      .query(
        `INSERT INTO user_sessions (sid, sess, expire) VALUES ($1, $2, $3)
         ON CONFLICT (sid) DO UPDATE SET sess = EXCLUDED.sess, expire = EXCLUDED.expire`,
        [sid, JSON.stringify(sess), expiryOf(sess)],
      )
      .then(() => this.#maybePrune())
      .then(() => callback(null))
      .catch(callback)
  }

  /** Called on every request because the cookie is rolling: extends the expiry only. */
  touch(sid, sess, callback = () => {}) {
    this.pool
      .query('UPDATE user_sessions SET expire = $2 WHERE sid = $1', [sid, expiryOf(sess)])
      .then(() => callback(null))
      .catch(callback)
  }

  destroy(sid, callback = () => {}) {
    this.pool
      .query('DELETE FROM user_sessions WHERE sid = $1', [sid])
      .then(() => callback(null))
      .catch(callback)
  }

  /** Removes expired rows now and then, so the table does not grow without limit. */
  async #maybePrune() {
    this.writes += 1
    if (this.writes % this.pruneEvery !== 0) return
    await this.pool.query('DELETE FROM user_sessions WHERE expire <= $1', [new Date()])
  }
}
