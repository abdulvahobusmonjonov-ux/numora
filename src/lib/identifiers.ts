/** Fictional test identifiers: a 9-digit configurable prefix plus a 5-digit sequence. */
export interface NumberSettings {
  customPrefix: string
  sequentialSuffix: string
  // Legacy fields are retained in memory for compatibility with older saved data.
  customCode: string
  startingNumber: number
  prefix: string
}

export const DEFAULT_PREFIX = '866887046'
export const PREFIX_PATTERN = /^\d{9}$/
const DIGITS = 5

/** Returns the configured numeric test prefix, or the safe project default. */
export const sanitizePrefix = (prefix: unknown): string =>
  typeof prefix === 'string' && PREFIX_PATTERN.test(prefix) ? prefix : DEFAULT_PREFIX

const formatWith = (prefix: string, value: number) => `${sanitizePrefix(prefix)}${String(value).padStart(DIGITS, '0')}`

export const DEFAULT__SETTINGS: NumberSettings = {
  customPrefix: DEFAULT_PREFIX,
  sequentialSuffix: '78299',
  customCode: formatWith(DEFAULT_PREFIX, 78299),
  startingNumber: 78299,
  prefix: DEFAULT_PREFIX,
}

export const _SETTINGS_KEY = 'numora:number-settings'
export const CODE_PREFIX = DEFAULT__SETTINGS.customPrefix
export const SEQUENCE_START = Number(DEFAULT__SETTINGS.sequentialSuffix)
export const SEQUENCE_STEP = 1

export function getSettings(): NumberSettings {
  if (typeof window === 'undefined') return DEFAULT__SETTINGS
  try {
    const stored = window.localStorage.getItem(_SETTINGS_KEY)
    if (!stored) return DEFAULT__SETTINGS
    const parsed = JSON.parse(stored) as Partial<NumberSettings>
    // Older saved data may hold a DEMO- prefix; use the current numeric default.
    const customPrefix = sanitizePrefix(typeof parsed.customPrefix === 'string' ? parsed.customPrefix : parsed.prefix)
    const sequentialSuffix = typeof parsed.sequentialSuffix === 'string'
      ? parsed.sequentialSuffix.padStart(5, '0').slice(-5)
      : typeof parsed.startingNumber === 'number'
        ? String(parsed.startingNumber).padStart(5, '0').slice(-5)
        : DEFAULT__SETTINGS.sequentialSuffix
    return {
      customPrefix,
      sequentialSuffix,
      customCode: formatWith(customPrefix, Number(sequentialSuffix)),
      startingNumber: Number(sequentialSuffix),
      prefix: customPrefix,
    }
  } catch {
    return DEFAULT__SETTINGS
  }
}

export function saveSettings(settings: Pick<NumberSettings, 'customPrefix' | 'sequentialSuffix'>): void {
  if (typeof window !== 'undefined') {
    const customPrefix = sanitizePrefix(settings.customPrefix)
    const sequentialSuffix = settings.sequentialSuffix.padStart(5, '0').slice(-5)
    const normalized = {
      customPrefix,
      sequentialSuffix,
      customCode: formatWith(customPrefix, Number(sequentialSuffix)),
      startingNumber: Number(sequentialSuffix),
      prefix: customPrefix,
    }
    window.localStorage.setItem(_SETTINGS_KEY, JSON.stringify(normalized))
    window.dispatchEvent(new CustomEvent('numora:number-settings-changed', { detail: normalized }))
  }
}

export function formatIdentifier(value: number): string {
  return formatWith(getSettings().customPrefix, value)
}

/** Reads the 5-digit sequence value from the end of a code (also from older numeric codes). */
export function parseIdentifier(code: string): number | null {
  const match = code.match(/(\d{5})$/)
  return match ? Number(match[1]) : null
}

/** Converts a code saved in an older format to the current fictional format. */
export function normalizeIdentifier(code: string): string {
  const prefix = getSettings().customPrefix
  if (code.startsWith(prefix) && /^\d{14}$/.test(code)) return code
  const value = parseIdentifier(code)
  return value === null ? code : formatIdentifier(value)
}

export function formatPairForClipboard(pair: { a: string; b: string }): string {
  return `${pair.a}\n${pair.b}`
}
