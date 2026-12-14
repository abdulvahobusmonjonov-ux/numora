import { beforeEach, describe, expect, it } from 'vitest'
import { _SETTINGS_KEY, formatIdentifier, formatPairForClipboard, getSettings, normalizeIdentifier, parseIdentifier, saveSettings, SEQUENCE_START } from './identifiers'

beforeEach(() => localStorage.clear())

describe('fictional test identifier format', () => {
  it('uses the 866887046 prefix with a 5-digit sequential suffix', () => {
    expect(formatIdentifier(78299)).toBe('86688704678299')
  })

  it('never produces an all-digit, IMEI-like value', () => {
    for (let value = SEQUENCE_START; value < SEQUENCE_START + 100; value += 1) {
      const code = formatIdentifier(value)
      expect(code).toMatch(/^\d{14}$/)
      expect(code).not.toMatch(/^\d{15}$/)
    }
  })

  it('migrates the former DEMO- prefix to the requested numeric prefix', () => {
    localStorage.setItem(_SETTINGS_KEY, JSON.stringify({ customPrefix: 'DEMO-', sequentialSuffix: '78299' }))
    expect(getSettings().customPrefix).toBe('866887046')
    expect(formatIdentifier(78299)).toBe('86688704678299')
  })

  it('accepts another fictional letter prefix', () => {
    saveSettings({ customPrefix: '123456789', sequentialSuffix: '00042' })
    expect(formatIdentifier(42)).toBe('12345678900042')
  })

  it('parses and converts older DEMO records to the current numeric format', () => {
    expect(parseIdentifier('DEMO-00078299')).toBe(78299)
    expect(normalizeIdentifier('DEMO-00078299')).toBe('86688704678299')
    expect(normalizeIdentifier('86688704678299')).toBe('86688704678299')
  })

  it('formats two identifiers on separate lines', () => {
    expect(formatPairForClipboard({ a: '86688704678299', b: '86688704678300' })).toBe('86688704678299\n86688704678300')
  })
})
