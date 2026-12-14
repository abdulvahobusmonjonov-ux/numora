import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import bcrypt from 'bcryptjs'

export const BCRYPT_ROUNDS = 12

/**
 * Stores the single Super Admin account in a JSON file (data/admin.json).
 * Only a bcrypt hash of the password is ever written.
 */
export function createAdminStore(file) {
  async function read() {
    try {
      return JSON.parse(await readFile(file, 'utf8'))
    } catch (error) {
      if (error.code === 'ENOENT') return null
      throw error
    }
  }

  /** Writes atomically (temp file + rename) so a crash never leaves a half-written file. */
  async function write(admin) {
    await mkdir(dirname(file), { recursive: true })
    const tmp = `${file}.tmp`
    await writeFile(tmp, JSON.stringify(admin, null, 2), { encoding: 'utf8', mode: 0o600 })
    await rename(tmp, file)
  }

  /** Creates the initial Super Admin only if no account exists yet. Returns true if created. */
  async function ensureInitialAdmin(username, password) {
    if (await read()) return false
    const now = new Date().toISOString()
    await write({
      id: randomUUID(),
      username,
      passwordHash: await bcrypt.hash(password, BCRYPT_ROUNDS),
      role: 'super-admin',
      createdAt: now,
      updatedAt: now,
    })
    return true
  }

  async function update(changes) {
    const admin = await read()
    if (!admin) throw new Error('Super Admin account does not exist.')
    const next = { ...admin, ...changes, updatedAt: new Date().toISOString() }
    await write(next)
    return next
  }

  return { read, ensureInitialAdmin, update }
}
