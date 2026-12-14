import { beforeEach, describe, expect, it } from 'vitest'
import { _SETTINGS_KEY, formatIdentifier, formatPairForClipboard, getSettings, normalizeIdentifier, parseIdentifier, saveSettings, SEQUENCE_START } from './identifiers'

beforeEach(() => localStorage.clear())

describe('fictional DEMO identifier format', () => {
  it('uses a  prefix with 8 zero-padded digits', () => {
    expect(formatIdentifier(77889)).toBe('77889')
  })

  it('never produces an all-digit, IMEI-like value', () => {
    for (let value = SEQUENCE_START; value < SEQUENCE_START + 100; value += 1) {
      const code = formatIdentifier(value)
      expect(code).toMatch(/^[A-Z]{2,12}-\d{8}$/)
      expect(code).not.toMatch(/^\d+$/)
    }
  })

  it('falls back to  when saved settings hold a numeric prefix', () => {
    localStorage.setItem(_SETTINGS_KEY, JSON.stringify({ customPrefix: '866887046', sequentialSuffix: '77889' }))
    expect(getSettings().customPrefix).toBe('')
    expect(formatIdentifier(77889)).toBe('77889')
  })

  it('accepts another fictional letter prefix', () => {
    saveSettings({ customPrefix: 'TEST-', sequentialSuffix: '42' })
    expect(formatIdentifier(42)).toBe('TEST-42')
  })

  it('parses and converts older numeric records to the fictional format', () => {
    expect(parseIdentifier('77889')).toBe(77889)
    expect(normalizeIdentifier('77889')).toBe('77889')
    expect(normalizeIdentifier('86688704677889')).toBe('77889')
  })

  it('formats two identifiers on separate lines', () => {
    expect(formatPairForClipboard({ a: '77889', b: '77890' })).toBe('77889\n77890')
  })
})
