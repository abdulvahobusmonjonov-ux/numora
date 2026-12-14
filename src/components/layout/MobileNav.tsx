import type { Page } from '../../types'
import { cn } from '../../lib/format'
import { NAV_ITEMS } from './navigation'

interface MobileNavProps {
  current: Page
  onNavigate: (page: Page) => void
  consumedCount: number
}

export function MobileNav({ current, onNavigate, consumedCount }: MobileNavProps) {
  return (
    <nav
      aria-label="Main mobile"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.06] bg-ink-900/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
    >
      <div className="mx-auto grid max-w-md grid-cols-4">
        {NAV_ITEMS.map(({ page, label, icon: Icon }) => {
          const active = page === current
          return (
            <button
              key={page}
              type="button"
              onClick={() => onNavigate(page)}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'relative flex flex-col items-center gap-1 py-3 text-[11px] font-medium transition',
                active ? 'text-ink-100' : 'text-ink-400',
              )}
            >
              {active && <span className="absolute top-0 h-0.5 w-10 rounded-full bg-brand-500" />}
              <span className="relative">
                <Icon className={cn('size-5', active && 'text-brand-400')} />
                {page === 'history' && consumedCount > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-4 rounded-full bg-brand-500 px-1 text-center text-[10px] leading-4 text-white tabular-nums">
                    {consumedCount > 99 ? '99+' : consumedCount}
                  </span>
                )}
              </span>
              {label}
            </button>
          )
        })}
      </div>
    </nav>
  )
}
