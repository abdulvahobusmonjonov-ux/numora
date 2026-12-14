export type SlotKey = 'a' | 'b'

/** The pair currently on screen, as display strings. */
export interface IdentifierPair {
  id: string
  a: string
  b: string
  createdAt: number
}

/** One test code that has been copied and is therefore used up for good. */
export interface ConsumedCode {
  id: string
  code: string
  consumedAt: number
  /** "single": copied with its own Copy button. "both": copied with COPY BOTH. */
  method: 'single' | 'both'
}

export type Page = 'generator' | 'history' | 'settings' | 'number-settings'
