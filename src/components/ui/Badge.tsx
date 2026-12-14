import type { ReactNode } from 'react'
import { cn } from '../../lib/format'

type Tone = 'brand' | 'success' | 'neutral' | 'warning'

const tones: Record<Tone, string> = {
  brand: 'border-brand-400/25 bg-brand-500/10 text-brand-400',
  success: 'border-emerald-400/25 bg-emerald-400/10 text-emerald-300',
  neutral: 'border-white/10 bg-white/[0.04] text-ink-300',
  warning: 'border-amber-400/25 bg-amber-400/10 text-amber-300',
}

export function Badge({ tone = 'neutral', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-wide',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}
