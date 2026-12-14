import { Copy, CopyCheck, Loader2, RefreshCw } from 'lucide-react'
import { useNumora } from '../../context/NumoraContext'
import { cn, formatTime } from '../../lib/format'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { IdentifierRow } from './IdentifierRow'

export function IdentifierCard() {
  const { pair, copied, isReplacing, copySlot, copyBoth, skip } = useNumora()
  const anyCopied = copied.a || copied.b

  return (
    <section className="surface relative overflow-hidden rounded-3xl" aria-labelledby="pair-heading">
      <div
        aria-hidden
        className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-brand-400/60 to-transparent"
      />

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-4 sm:px-6">
        <div>
          <h2 id="pair-heading" className="text-sm font-semibold text-ink-100">
            Current pair
          </h2>
          <p className="mt-0.5 text-xs text-ink-400">Issued at {formatTime(pair.createdAt)}</p>
        </div>
        {isReplacing ? (
          <Badge tone="warning">
            <Loader2 className="size-3 animate-spin" /> Loading next
          </Badge>
        ) : anyCopied ? (
          <Badge tone="brand">1 of 2 copied</Badge>
        ) : (
          <Badge tone="success">
            <span className="size-1.5 rounded-full bg-emerald-400" /> Available
          </Badge>
        )}
      </div>

      <div
        key={pair.id}
        className={cn(
          'flex animate-fade-up flex-col gap-3 p-4 transition duration-300 sm:p-6',
          isReplacing && 'scale-[0.99] opacity-40 blur-[1px]',
        )}
      >
        <IdentifierRow slot="a" value={pair.a} copied={copied.a} disabled={isReplacing} onCopy={() => copySlot('a')} />
        <IdentifierRow slot="b" value={pair.b} copied={copied.b} disabled={isReplacing} onCopy={() => copySlot('b')} />
      </div>

      <div className="flex flex-col-reverse gap-2 border-t border-white/[0.06] bg-white/[0.01] px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <Button
          variant="ghost"
          onClick={skip}
          disabled={isReplacing}
          icon={<RefreshCw className="size-4" />}
          className="w-full sm:w-auto"
        >
          Skip pair
        </Button>
        <Button
          variant="primary"
          size="lg"
          onClick={copyBoth}
          disabled={isReplacing}
          icon={isReplacing ? <CopyCheck className="size-4" /> : <Copy className="size-4" />}
          className="w-full tracking-[0.12em] sm:w-auto sm:min-w-44"
        >
          {isReplacing ? 'COPIED' : 'COPY BOTH'}
        </Button>
      </div>
    </section>
  )
}
