import { Check } from 'lucide-react'
import type { ConsumedCode } from '../../types'
import { formatDate, formatTime } from '../../lib/format'
import { IdentifierValue } from '../ui/IdentifierValue'

export function HistoryItem({ item }: { item: ConsumedCode }) {
  const method = item.method === 'both' ? 'Copy both' : 'Single copy'

  return (
    <li className="group px-4 py-3.5 transition-colors hover:bg-white/[0.018] sm:px-6 sm:py-4">
      <div className="flex items-center gap-3 sm:grid sm:grid-cols-[minmax(0,1fr)_140px_112px] sm:gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="grid size-8 shrink-0 place-items-center rounded-lg border border-emerald-400/15 bg-emerald-400/[0.07] text-emerald-300">
            <Check className="size-3.5" strokeWidth={2.5} />
          </div>
          <IdentifierValue
            code={item.code}
            struck
            className="min-w-0 truncate text-sm sm:text-[15px]"
          />
        </div>

        <span className="hidden rounded-md border border-white/[0.06] bg-white/[0.025] px-2 py-1 text-[11px] font-medium text-ink-300 sm:inline-flex sm:w-fit">
          {method}
        </span>

        <time
          className="ml-auto shrink-0 tabular-nums text-xs text-ink-400 sm:ml-0 sm:text-right"
          dateTime={new Date(item.consumedAt).toISOString()}
          title={formatDate(item.consumedAt)}
        >
          {formatTime(item.consumedAt)}
        </time>
      </div>

      <div className="mt-2 flex pl-11 sm:hidden">
        <span className="rounded-md border border-white/[0.06] bg-white/[0.025] px-2 py-1 text-[10px] font-medium text-ink-300">
          {method}
        </span>
      </div>
    </li>
  )
}
