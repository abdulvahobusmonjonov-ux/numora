import { History, Search, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { HistoryItem } from '../components/history/HistoryItem'
import { Button } from '../components/ui/Button'
import { PageHeader } from '../components/ui/PageHeader'
import { useNumora } from '../context/NumoraContext'

export function HistoryPage() {
  const { history, clearHistory } = useNumora()
  const [searchQuery, setSearchQuery] = useState('')

  const handleClear = () => {
    if (!window.confirm('Clear all consumed test records?')) return
    clearHistory()
    setSearchQuery('')
  }

  const normalizedQuery = searchQuery.trim().toLowerCase()
  const filteredHistory = normalizedQuery
    ? history.filter((item) => item.code.toLowerCase().includes(normalizedQuery))
    : history

  const singleCount = history.filter((item) => item.method === 'single').length
  const bothCount = history.length - singleCount

  return (
    <div className="flex flex-col gap-6 sm:gap-8">
      <PageHeader
        title="Consumed"
        description="Codes you have copied. They are used up and will never be shown again."
        actions={
          history.length > 0 && (
            <Button
              variant="danger"
              size="sm"
              onClick={handleClear}
              icon={<Trash2 className="size-3.5" />}
              className="w-full sm:w-auto"
            >
              Clear history
            </Button>
          )
        }
      />

      {history.length === 0 ? (
        <div className="surface flex min-h-72 flex-col items-center justify-center rounded-3xl px-6 py-12 text-center sm:min-h-80">
          <div className="grid size-14 place-items-center rounded-2xl border border-brand-400/15 bg-brand-500/[0.08] shadow-[0_16px_40px_-20px_rgb(139_123_255/0.55)]">
            <History className="size-6 text-brand-400" strokeWidth={1.75} />
          </div>
          <p className="mt-5 text-base font-semibold text-ink-100">No consumed codes yet.</p>
          <p className="mt-2 max-w-sm text-sm leading-6 text-ink-400">
            Copied codes will appear here once they are used.
          </p>
        </div>
      ) : (
        <section className="overflow-hidden rounded-3xl border border-white/[0.07] bg-ink-900/60 shadow-[0_24px_60px_-32px_rgb(0_0_0/0.75)]">
          <div className="flex flex-col gap-4 border-b border-white/[0.06] px-4 py-4 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-[0.16em] text-ink-400">Usage history</p>
                <p className="mt-1 text-sm font-medium text-ink-100">
                  {history.length} {history.length === 1 ? 'code' : 'codes'} consumed
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs text-ink-400">
                {bothCount > 0 && (
                  <span className="rounded-lg border border-brand-400/15 bg-brand-500/[0.08] px-2.5 py-1.5">
                    {bothCount} copy both
                  </span>
                )}
                {singleCount > 0 && (
                  <span className="rounded-lg border border-white/[0.07] bg-white/[0.03] px-2.5 py-1.5">
                    {singleCount} single
                  </span>
                )}
              </div>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search consumed codes"
                aria-label="Search consumed codes"
                className="h-11 w-full rounded-xl border border-white/[0.08] bg-ink-950/50 pl-10 pr-11 text-sm text-ink-100 outline-none transition placeholder:text-ink-400 focus:border-brand-400/50 focus:ring-2 focus:ring-brand-500/10"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-lg text-ink-400 transition hover:bg-white/[0.06] hover:text-ink-100"
                >
                  <X className="size-4" />
                </button>
              )}
            </div>
          </div>

          {filteredHistory.length === 0 ? (
            <div className="flex min-h-52 flex-col items-center justify-center px-6 py-12 text-center">
              <div className="grid size-12 place-items-center rounded-xl border border-white/[0.07] bg-white/[0.025]">
                <Search className="size-5 text-ink-400" />
              </div>
              <p className="mt-4 text-sm font-semibold text-ink-100">No results found</p>
              <p className="mt-1.5 text-xs text-ink-400">Try a different  identifier or clear the search.</p>
            </div>
          ) : (
            <>
              <div className="hidden grid-cols-[minmax(0,1fr)_140px_112px] items-center px-6 py-2.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-400 sm:grid">
                <span>Code</span>
                <span>Copy method</span>
                <span className="text-right">Time</span>
              </div>

              <ul className="divide-y divide-white/[0.05]">
                {filteredHistory.map((item) => (
                  <HistoryItem key={item.id} item={item} />
                ))}
              </ul>
            </>
          )}
        </section>
      )}
    </div>
  )
}
