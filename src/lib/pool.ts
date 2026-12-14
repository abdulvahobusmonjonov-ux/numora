import type { SlotKey } from '../types'
import { getSettings, SEQUENCE_STEP } from './identifiers'

/**
 * Pure state for the test-code pool.
 *
 * Every code is in exactly one of these places:
 *  - never issued:  value >= nextFresh
 *  - on screen:     pair.a / pair.b
 *  - returned:      pool (issued, skipped without being copied, free to reissue)
 *  - used up:       copied at some point; held nowhere, so it can never come back
 *
 * Copied codes never enter the pool and nextFresh only moves forward, so a used
 * code is never shown again — even if history is cleared.
 */
export interface GeneratorState {
  nextFresh: number
  /** Returned, unused codes, ascending. Reissued before fresh codes. */
  pool: number[]
  pair: Record<SlotKey, number>
  copied: Record<SlotKey, boolean>
  issuedAt: number
}

/** Takes `count` codes: lowest returned codes first, then fresh ones. `exclude` is never drawn. */
function draw(pool: number[], nextFresh: number, count: number, exclude: ReadonlySet<number> = new Set()) {
  const values: number[] = []
  const remaining: number[] = []
  for (const value of pool) {
    if (values.length < count && !exclude.has(value)) values.push(value)
    else remaining.push(value)
  }
  let fresh = nextFresh
  while (values.length < count) {
    values.push(fresh)
    fresh += SEQUENCE_STEP
  }
  return { values, pool: remaining, nextFresh: fresh }
}

export function createInitialState(now = Date.now()): GeneratorState {
  const { startingNumber, sequentialSuffix } = getSettings()
  const initialSuffix = typeof startingNumber === 'number' ? startingNumber : Number(sequentialSuffix)
  const { values, pool, nextFresh } = draw([], initialSuffix, 2)
  return { nextFresh, pool, pair: { a: values[0], b: values[1] }, copied: { a: false, b: false }, issuedAt: now }
}

export function isFullyCopied(state: GeneratorState): boolean {
  return state.copied.a && state.copied.b
}

/** Marks one code as copied (used up). Copying it again changes nothing. */
export function markCopied(state: GeneratorState, slot: SlotKey): GeneratorState {
  if (state.copied[slot]) return state
  return { ...state, copied: { ...state.copied, [slot]: true } }
}

/**
 * Moves on to the next pair. Codes on screen that were not copied go back to
 * the pool. They are not reused for the very next pair, so a skip always shows
 * different codes, but they come back later.
 */
export function advance(state: GeneratorState, now = Date.now()): { state: GeneratorState; returned: number[] } {
  const returned = (['a', 'b'] as const).filter((slot) => !state.copied[slot]).map((slot) => state.pair[slot])
  const { values, pool, nextFresh } = draw(state.pool, state.nextFresh, 2, new Set(returned))
  const nextPool = [...pool, ...returned].sort((x, y) => x - y)
  return {
    state: { nextFresh, pool: nextPool, pair: { a: values[0], b: values[1] }, copied: { a: false, b: false }, issuedAt: now },
    returned,
  }
}
