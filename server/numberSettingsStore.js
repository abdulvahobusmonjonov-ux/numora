import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

/**
 * Fictional DEMO test codes only: a letter prefix ending in "-" plus 8
 * zero-padded digits, e.g. DEMO-00078299. The letters and hyphen mean a code
 * can never be a real numeric device IMEI. Numeric prefixes are never accepted
 * or produced: any non-letter prefix (also in old saved data) becomes DEMO-.
 */
export const DEFAULT_PREFIX = 'DEMO-'
export const PREFIX_PATTERN = /^[A-Z]{2,12}-$/
export const SUFFIX_DIGITS = 8

/** Returns a valid fictional letter prefix, or DEMO-. */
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
    // Saved data with a numeric prefix is switched to DEMO-; its sequence and cursor are kept.
    const customPrefix = sanitizeNumberPrefix(typeof data.customPrefix === 'string' ? data.customPrefix : data.prefix)
    const sequentialSuffix = typeof data.sequentialSuffix === 'string'
      ? data.sequentialSuffix.padStart(5, '0').slice(-5)
      : String(typeof data.startingNumber === 'number' ? data.startingNumber : DEFAULT_NUMBER_SETTINGS.startingNumber).padStart(5, '0').slice(-5)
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
