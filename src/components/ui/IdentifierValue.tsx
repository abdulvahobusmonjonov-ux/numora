import { CODE_PREFIX } from '../../lib/identifiers'
import { cn } from '../../lib/format'

interface IdentifierValueProps {
  code: string
  className?: string
  /** Strike the value through (used codes in history). */
  struck?: boolean
}

/**
 * A code shown in full as one continuous, selectable string, exactly as it is
 * copied. A click selects the whole code.
 */
export function IdentifierValue({ code, className, struck }: IdentifierValueProps) {
  const hasPrefix = code.startsWith(CODE_PREFIX)
  const digits = hasPrefix ? code.slice(CODE_PREFIX.length) : code
  return (
    <span
      aria-label={code}
      className={cn(
        'cursor-text font-mono tracking-wider select-all',
        struck && 'text-ink-400 line-through decoration-ink-300/70 decoration-[1.5px]',
        className,
      )}
    >
      {hasPrefix && <span className={cn(!struck && 'text-accent-400')}>{CODE_PREFIX}</span>}
      {digits}
    </span>
  )
}
