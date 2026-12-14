import type { SlotKey } from '../../types'
import { cn } from '../../lib/format'
import { CopyButton } from '../ui/CopyButton'
import { IdentifierValue } from '../ui/IdentifierValue'

interface IdentifierRowProps {
  slot: SlotKey
  value: string
  copied: boolean
  disabled?: boolean
  onCopy: () => void
}

export function IdentifierRow({ slot, value, copied, disabled, onCopy }: IdentifierRowProps) {
  const letter = slot.toUpperCase()
  return (
    <div
      className={cn(
        'flex items-center gap-3 rounded-2xl border p-3 transition sm:gap-4 sm:p-4',
        copied ? 'border-emerald-400/20 bg-emerald-400/[0.04]' : 'border-white/[0.07] bg-ink-950/40',
      )}
    >
      <div
        className={cn(
          'grid size-10 shrink-0 place-items-center rounded-xl font-mono text-sm font-semibold',
          copied ? 'bg-emerald-400/10 text-emerald-300' : 'bg-brand-500/10 text-brand-400',
        )}
      >
        {letter}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-ink-400">
          Code {letter}
          {copied && <span className="ml-2 normal-case tracking-normal text-emerald-300">· copied</span>}
        </p>
        <IdentifierValue
          code={value}
          className="mt-1 block truncate text-[15px] font-semibold text-ink-100 sm:text-lg"
        />
      </div>
      <CopyButton label={`code ${letter}`} copied={copied} disabled={disabled} onCopy={onCopy} />
    </div>
  )
}
