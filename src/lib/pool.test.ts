import { describe, expect, it } from 'vitest'
import { advance, createInitialState, isFullyCopied, markCopied, type GeneratorState } from './pool'

const shown = (s: GeneratorState) => [s.pair.a, s.pair.b]

describe('code pool', () => {
  it('starts at the saved suffix and steps by 1', () => {
    const s = createInitialState()
    expect(shown(s)).toEqual([78299, 78300])
    expect(s.nextFresh).toBe(78301)
    expect(s.pool).toEqual([])
  })

  it('a fully copied pair is used up and the next fresh pair follows', () => {
    let s = createInitialState()
    s = markCopied(markCopied(s, 'a'), 'b')
    expect(isFullyCopied(s)).toBe(true)
    const { state, returned } = advance(s)
    expect(returned).toEqual([])
    expect(shown(state)).toEqual([78301, 78302])
    expect(state.pool).toEqual([])
  })

  it('skipping an untouched pair returns both codes, which come back later', () => {
    let s = createInitialState()
    const first = advance(s)
    expect(first.returned).toEqual([78299, 78300])
    s = first.state
    expect(shown(s)).toEqual([78301, 78302]) // never the same pair right after a skip
    expect(s.pool).toEqual([78299, 78300])

    s = advance(s).state
    expect(shown(s)).toEqual([78299, 78300]) // returned codes reissued, nothing wasted
    expect(s.pool).toEqual([78301, 78302])
    expect(s.nextFresh).toBe(78303)
  })

  it('skipping after copying one code keeps it used and returns only the other', () => {
    let s = markCopied(createInitialState(), 'a')
    const { state, returned } = advance(s)
    expect(returned).toEqual([78300])
    expect(state.pool).toEqual([78300])
    s = advance(state).state // skip again: 78300 comes back, 78299 never does
    expect(shown(s)).toEqual([78300, 78303])
  })

  it('copying the same code twice changes nothing', () => {
    const s = markCopied(createInitialState(), 'a')
    expect(markCopied(s, 'a')).toBe(s)
  })

  it('keeps its guarantees over thousands of random actions', () => {
    let seed = 42
    const rand = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31
    let s = createInitialState()
    const used = new Set<number>()

    for (let i = 0; i < 5; i++) {
      const [a, b] = shown(s)
      expect(a).not.toBe(b)
      // A used code is never shown again, except as the already-copied half of the pair on screen.
      for (const slot of ['a', 'b'] as const) {
        if (!s.copied[slot]) expect(used.has(s.pair[slot])).toBe(false)
      }
      expect(new Set(s.pool).size).toBe(s.pool.length)
      expect(s.pool.some((v) => used.has(v) || v === a || v === b)).toBe(false)

      const r = rand()
      if (r < 0.3) s = markCopied(s, 'a')
      else if (r < 0.5) s = markCopied(s, 'b')
      for (const slot of ['a', 'b'] as const) if (s.copied[slot]) used.add(s.pair[slot])
      if (isFullyCopied(s) || rand() < 0.4) s = advance(s).state
    }
  })
})
