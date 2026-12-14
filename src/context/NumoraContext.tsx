import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { ConsumedCode, IdentifierPair, SlotKey } from '../types'
import { formatIdentifier, formatPairForClipboard, getSettings, normalizeIdentifier, parseIdentifier, SEQUENCE_START, SEQUENCE_STEP } from '../lib/identifiers'
import { advance, isFullyCopied, type GeneratorState } from '../lib/pool'
import { copyText } from '../lib/clipboard'
import { useLocalStorage } from '../hooks/useLocalStorage'
import { useToast } from './ToastContext'

/** Delay before a fully copied pair is swapped for the next one (lets the UI animate). */
const REPLACE_DELAY = 900
const HISTORY_LIMIT = 1000

const KEYS = {
  state: 'numora:generator',
  history: 'numora:consumed',
} as const

/** Keys written by earlier versions; read once for migration. */
const LEGACY = {
  sequence: 'numora:sequence',
  copied: 'numora:seq-copied',
  history: 'numora:seq-history',
} as const

interface NumoraApi {
  pair: IdentifierPair
  copied: Record<SlotKey, boolean>
  isReplacing: boolean
  history: ConsumedCode[]
  copySlot: (slot: SlotKey) => Promise<void>
  copyBoth: () => Promise<void>
  skip: () => void
  clearHistory: () => void
}

const NumoraContext = createContext<NumoraApi | null>(null)

const readJson = <T,>(key: string): T | null => {
  const raw = localStorage.getItem(key)
  return raw ? (JSON.parse(raw) as T) : null
}

const newId = () => crypto.randomUUID()

/**
 * Converts data saved by the previous counter-based version:
 * used pairs become used codes, and pairs that were only skipped go back to
 * the pool so no unused code is wasted.
 */
function migrateLegacyStorage() {
  if (localStorage.getItem(KEYS.state)) return
  const sequence = readJson<{ cursor: number }>(LEGACY.sequence)
  if (!sequence) return

  const oldCopied = readJson<Record<SlotKey, boolean>>(LEGACY.copied) ?? { a: false, b: false }
  const oldHistory =
    readJson<Array<{ a: string; b: string; consumedAt: number; method: 'both' | 'individual' | 'skipped' }>>(LEGACY.history) ?? []

  const current = { a: sequence.cursor, b: sequence.cursor + SEQUENCE_STEP }
  const nextFresh = sequence.cursor + 2 * SEQUENCE_STEP
  const consumed: ConsumedCode[] = []
  const used = new Set<number>()
  const returned = new Set<number>()

  for (const entry of oldHistory) {
    for (const code of [entry.a, entry.b]) {
      const value = parseIdentifier(code)
      if (value === null || value < SEQUENCE_START || value >= nextFresh) continue
      if (entry.method === 'skipped') {
        returned.add(value)
      } else if (!used.has(value)) {
        used.add(value)
        consumed.push({ id: newId(), code: formatIdentifier(value), consumedAt: entry.consumedAt, method: entry.method === 'both' ? 'both' : 'single' })
      }
    }
  }
  const pool = [...returned].filter((v) => !used.has(v) && v !== current.a && v !== current.b).sort((x, y) => x - y)

  const state: GeneratorState = { nextFresh, pool, pair: current, copied: oldCopied, issuedAt: Date.now() }
  localStorage.setItem(KEYS.state, JSON.stringify(state))
  if (!localStorage.getItem(KEYS.history)) localStorage.setItem(KEYS.history, JSON.stringify(consumed))
}

/**
 * If the page was reloaded while a fully copied pair was waiting to be
 * replaced, move on now so a used pair is never shown as available.
 */
function advancePastFullyCopiedPair() {
  const state = readJson<GeneratorState>(KEYS.state)
  if (state && isFullyCopied(state)) localStorage.setItem(KEYS.state, JSON.stringify(advance(state).state))
}

/** Rewrites history saved in an older code format (e.g. TEST…) to the current one. */
function migrateHistoryCodes() {
  const history = readJson<ConsumedCode[]>(KEYS.history)
  if (!history || history.every((entry) => entry.code === normalizeIdentifier(entry.code))) return
  localStorage.setItem(KEYS.history, JSON.stringify(history.map((entry) => ({ ...entry, code: normalizeIdentifier(entry.code) }))))
}

try {
  migrateLegacyStorage()
  migrateHistoryCodes()
  advancePastFullyCopiedPair()
} catch {
  // storage unavailable or unreadable – start from defaults
}

export function NumoraProvider({ children }: { children: ReactNode }) {
  const { notify } = useToast()
  const [history, setHistory] = useLocalStorage<ConsumedCode[]>(KEYS.history, [])
  const initialSettings = getSettings()
  const initialPairValue = Number(initialSettings.sequentialSuffix)
  const [pair, setPair] = useState<IdentifierPair>({
    id: 'initial',
    a: formatIdentifier(initialPairValue),
    b: formatIdentifier(initialPairValue + 1),
    createdAt: Date.now(),
  })
  const [copied, setCopied] = useState<Record<SlotKey, boolean>>({ a: false, b: false })
  const [isReplacing, setIsReplacing] = useState(false)
  const replaceTimer = useRef<number | undefined>(undefined)
  const requestLock = useRef(false)

  const issuePair = useCallback(async () => {
    if (requestLock.current) return
    requestLock.current = true
    try {
      const response = await fetch('/api/generator/pair', { method: 'POST', credentials: 'include' })
      const data = await response.json()
      if (!response.ok || !Array.isArray(data.numbers) || data.numbers.length < 2) throw new Error('Could not load the saved starting number.')
      const now = Date.now()
      setPair({ id: `${data.numbers[0]}-${data.numbers[1]}-${now}`, a: data.numbers[0], b: data.numbers[1], createdAt: now })
      setCopied({ a: false, b: false })
    } catch (error) {
      notify({ tone: 'error', title: 'Generator unavailable', description: error instanceof Error ? error.message : 'Could not load numbers.' })
    } finally {
      requestLock.current = false
    }
  }, [notify])

  useEffect(() => {
    void issuePair()
  }, [issuePair])

  useEffect(() => {
    const refreshSettings = () => { void issuePair() }
    window.addEventListener('numora:number-settings-changed', refreshSettings)
    window.addEventListener('storage', refreshSettings)
    return () => {
      window.removeEventListener('numora:number-settings-changed', refreshSettings)
      window.removeEventListener('storage', refreshSettings)
      window.clearTimeout(replaceTimer.current)
    }
  }, [issuePair])

  const consume = useCallback(
    (slots: SlotKey[], method: ConsumedCode['method']) => {
      const fresh = slots.filter((slot) => !copied[slot])
      if (fresh.length === 0) return
      const now = Date.now()
      const entries = fresh.map((slot) => ({ id: newId(), code: pair[slot], consumedAt: now, method }))
      setHistory((list) => [...entries, ...list].slice(0, HISTORY_LIMIT))
      const nextCopied = { ...copied }
      fresh.forEach((slot) => { nextCopied[slot] = true })
      setCopied(nextCopied)
      if (nextCopied.a && nextCopied.b) {
        setIsReplacing(true)
        window.clearTimeout(replaceTimer.current)
        replaceTimer.current = window.setTimeout(() => {
          setIsReplacing(false)
          void issuePair()
        }, REPLACE_DELAY)
      }
    },
    [copied, pair, setHistory, issuePair],
  )

  const copySlot = useCallback(
    async (slot: SlotKey) => {
      if (isReplacing || copied[slot]) return
      const ok = await copyText(pair[slot])
      if (!ok) {
        notify({ tone: 'error', title: 'Copy failed', description: 'Your browser blocked clipboard access.' })
        return
      }
      notify({ title: `Code ${slot.toUpperCase()} copied`, description: pair[slot] })
      consume([slot], 'single')
    },
    [pair, copied, isReplacing, notify, consume],
  )

  const copyBoth = useCallback(
    async () => {
      if (isReplacing) return
      const ok = await copyText(formatPairForClipboard(pair))
      if (!ok) {
        notify({ tone: 'error', title: 'Copy failed', description: 'Your browser blocked clipboard access.' })
        return
      }
      notify({ title: 'Both codes copied', description: `${pair.a} · ${pair.b}` })
      consume(['a', 'b'], 'both')
    },
    [pair, isReplacing, notify, consume],
  )

  const skip = useCallback(() => {
    if (isReplacing) return
    setIsReplacing(true)
    void issuePair().finally(() => setIsReplacing(false))
  }, [isReplacing, issuePair])

  const clearHistory = useCallback(() => {
    setHistory([])
    notify({ tone: 'info', title: 'History cleared', description: 'Used codes stay excluded by the persisted server counter.' })
  }, [setHistory, notify])

  const value = useMemo<NumoraApi>(
    () => ({ pair, copied, isReplacing, history, copySlot, copyBoth, skip, clearHistory }),
    [pair, copied, isReplacing, history, copySlot, copyBoth, skip, clearHistory],
  )

  return <NumoraContext.Provider value={value}>{children}</NumoraContext.Provider>
}

export function useNumora() {
  const ctx = useContext(NumoraContext)
  if (!ctx) throw new Error('useNumora must be used inside <NumoraProvider>')
  return ctx
}
