import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

/**
 * Fictional test codes only: a letter prefix ending in "-" plus 8 zero-padded
 * digits, e.g. 00077889. The letters and hyphen mean a code can never be
 * mistaken for (or pasted as) a real numeric device IMEI.
 */
export const DEMO_PREFIX = ''
export const DEMO_PREFIX_PATTERN = /^[A-Z]{2,12}-$/
export const DEMO_DIGITS = 8

/** Returns the prefix if it is a fictional letter prefix, otherwise . */
export const sanitizeDemoPrefix = (prefix) =>
  typeof prefix === 'string' && DEMO_PREFIX_PATTERN.test(prefix) ? prefix : DEMO_PREFIX

export const formatDemoCode = (prefix, value) =>
  `${sanitizeDemoPrefix(prefix)}${String(value).padStart(DEMO_DIGITS, '0')}`

export const DEFAULT_NUMBER_SETTINGS = {
  customPrefix: DEMO_PREFIX,
  sequentialSuffix: '77889',
  customCode: formatDemoCode(DEMO_PREFIX, 77889),
  startingNumber: 77889,
  prefix: DEMO_PREFIX,
  nextCursor: 77889,
}

export function createNumberSettingsStore(file) {
  let operation = Promise.resolve()

  const enqueue = (task) => {
    const run = operation.then(task, task)
    operation = run.catch(() => undefined)
    return run
  }

  function normalize(data = {}) {
    // Older saved data may hold a numeric prefix; it is replaced with  (the cursor is kept).
    const customPrefix = sanitizeDemoPrefix(typeof data.customPrefix === 'string' ? data.customPrefix : data.prefix)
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
      customCode: formatDemoCode(customPrefix, startingNumber),
      startingNumber,
      prefix: customPrefix,
      nextCursor,
    }
  }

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
        numbers.push(formatDemoCode(settings.customPrefix, cursor))
        cursor = (cursor + 1) % 100000
      }
      const updated = { ...settings, nextCursor: cursor }
      await write(updated)
      return { ...updated, numbers }
    })
  }

  return { read, update, reset, issue }
}
