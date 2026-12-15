import { beforeEach, describe, expect, it } from 'vitest'
import { _SETTINGS_KEY, formatIdentifier, formatPairForClipboard, getSettings, normalizeIdentifier, parseIdentifier, saveSettings, SEQUENCE_START } from './identifiers'

beforeEach(() => localStorage.clear())

describe('fictional DEMO identifier format', () => {
  it('uses a DEMO- prefix with 8 zero-padded digits', () => {
    expect(formatIdentifier(78299)).toBe('DEMO-00078299')
  })

  it('never produces an all-digit, IMEI-like value', () => {
    for (let value = SEQUENCE_START; value < SEQUENCE_START + 100; value += 1) {
      const code = formatIdentifier(value)
      expect(code).toMatch(/^[A-Z]{2,12}-\d{8}$/)
      expect(code).not.toMatch(/^\d+$/)
    }
  })

  it('falls back to DEMO- when saved settings hold a numeric prefix', () => {
    localStorage.setItem(_SETTINGS_KEY, JSON.stringify({ customPrefix: '866887046', sequentialSuffix: '78299' }))
    expect(getSettings().customPrefix).toBe('DEMO-')
    expect(formatIdentifier(78299)).toBe('DEMO-00078299')
  })

  it('accepts another fictional letter prefix and rejects a numeric one', () => {
    saveSettings({ customPrefix: 'TEST-', sequentialSuffix: '00042' })
    expect(formatIdentifier(42)).toBe('TEST-00000042')
    saveSettings({ customPrefix: '123456789', sequentialSuffix: '00042' })
    expect(formatIdentifier(42)).toBe('DEMO-00000042')
  })

  it('parses and converts older numeric records to the fictional format', () => {
    expect(parseIdentifier('DEMO-00078299')).toBe(78299)
    expect(normalizeIdentifier('DEMO-00078299')).toBe('DEMO-00078299')
    expect(normalizeIdentifier('86688704678299')).toBe('DEMO-00078299')
  })

  it('formats two identifiers on separate lines', () => {
    expect(formatPairForClipboard({ a: 'DEMO-00078299', b: 'DEMO-00078300' })).toBe('DEMO-00078299\nDEMO-00078300')
  })
})
