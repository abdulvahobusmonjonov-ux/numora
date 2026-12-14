import { Check, Copy } from 'lucide-react'
import { cn } from '../../lib/format'

interface CopyButtonProps {
  onCopy: () => void
  /** What is being copied, for screen readers, e.g. "code A". */
  label: string
  copied?: boolean
  disabled?: boolean
}

export function CopyButton({ onCopy, label, copied = false, disabled }: CopyButtonProps) {
  return (
    <button
      type="button"
      onClick={onCopy}
      disabled={disabled}
      aria-label={`Copy ${label}`}
      title={copied ? 'Copied' : 'Copy'}
      className={cn(
        'grid size-10 shrink-0 place-items-center rounded-xl border transition duration-150 active:scale-95',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-400 disabled:opacity-50',
        copied
          ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300'
          : 'border-white/10 bg-white/[0.03] text-ink-300 hover:border-brand-400/40 hover:bg-brand-500/10 hover:text-brand-400',
      )}
    >
      {copied ? <Check className="size-4" strokeWidth={2.5} /> : <Copy className="size-4" />}
    </button>
  )
}
