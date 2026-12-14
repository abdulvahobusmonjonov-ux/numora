import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

/** Fictional test codes: a configurable 9-digit prefix plus a 5-digit sequence. */
export const DEFAULT_PREFIX = '866887046'
export const PREFIX_PATTERN = /^\d{9}$/
export const SUFFIX_DIGITS = 5

/** Returns a valid numeric test prefix, or the project default. */
export const sanitizeNumberPrefix = (prefix) =>
  typeof prefix === 'string' && PREFIX_PATTERN.test(prefix) ? prefix : DEFAULT_PREFIX

export const formatTestCode = (prefix, value) =>
  `${sanitizeNumberPrefix(prefix)}${String(value).padStart(SUFFIX_DIGITS, '0')}`

export const DEFAULT_NUMBER_SETTINGS = {
  customPrefix: DEFAULT_PREFIX,
  sequentialSuffix: '78299',
  customCode: formatTestCode(DEFAULT_PREFIX, 78299),
  startingNumber: 78299,
  prefix: DEFAULT_PREFIX,
  nextCursor: 78299,
}

/** Shared by the JSON-file store and the PostgreSQL store (server/pgStores.js). */
export function normalizeNumberSettings(data = {}) {
    // Older saved data used DEMO-; switch to the new numeric default and keep its sequence/cursor.
    const customPrefix = sanitizeNumberPrefix(typeof data.customPrefix === 'string' ? data.customPrefix : data.prefix)
    const sequentialSuffix = typeof data.sequentialSuffix === 'string'
      ? data.sequentialSuffix.padStart(5, '0').slice(-5)
      : String(typeof data.startingNumber === 'number' ? data.startingNumber : DEFAULT_NUMBER_SETTINGS.startingNumber).padStart(SUFFIX_DIGITS, '0').slice(-SUFFIX_DIGITS)
    const startingNumber = Number(sequentialSuffix)
    const nextCursor = Number.isInteger(data.nextCursor)
      ? ((data.nextCursor % 100000) + 100000) % 100000
      : startingNumber
    return {
      customPrefix,
      sequentialSuffix,
      customCode: formatTestCode(customPrefix, startingNumber),
      startingNumber,
      prefix: customPrefix,
      nextCursor,
    }
}

export function createNumberSettingsStore(file) {
  let operation = Promise.resolve()

  const enqueue = (task) => {
    const run = operation.then(task, task)
    operation = run.catch(() => undefined)
    return run
  }

  const normalize = normalizeNumberSettings

  async function readRaw() {
    try {
      return normalize(JSON.parse(await readFile(file, 'utf8')))
    } catch (error) {
      if (error.code === 'ENOENT') return { ...DEFAULT_NUMBER_SETTINGS }
      throw error
    }
  }

  async function write(settings) {
    await mkdir(dirname(file), { recursive: true })
    const tmp = `${file}.tmp`
    await writeFile(tmp, JSON.stringify(settings, null, 2), { encoding: 'utf8', mode: 0o600 })
    await rename(tmp, file)
  }

  async function read() {
    return enqueue(readRaw)
  }

  async function update(settings) {
    return enqueue(async () => {
      const normalized = normalize({ ...settings, sequentialSuffix: String(settings.sequentialSuffix).padStart(5, '0').slice(-5) })
      normalized.nextCursor = normalized.startingNumber
      await write(normalized)
      return normalized
    })
  }

  async function reset() {
    return enqueue(async () => {
      const settings = { ...DEFAULT_NUMBER_SETTINGS, nextCursor: DEFAULT_NUMBER_SETTINGS.startingNumber }
      await write(settings)
      return settings
    })
  }

  async function issue(count = 2) {
    return enqueue(async () => {
      const settings = await readRaw()
      const numbers = []
      let cursor = settings.nextCursor
      for (let index = 0; index < count; index += 1) {
        numbers.push(formatTestCode(settings.customPrefix, cursor))
        cursor = (cursor + 1) % 100000
      }
      const updated = { ...settings, nextCursor: cursor }
      await write(updated)
      return { ...updated, numbers }
    })
  }

  return { read, update, reset, issue }
}
