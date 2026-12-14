import { LogOut } from 'lucide-react'
import type { Page } from '../../types'
import { cn } from '../../lib/format'
import { Logo } from './Logo'
import { NAV_ITEMS } from './navigation'

interface SidebarProps {
  current: Page
  onNavigate: (page: Page) => void
  consumedCount: number
  onLogout: () => Promise<void>
}

export function Sidebar({ current, onNavigate, consumedCount, onLogout }: SidebarProps) {
  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-white/[0.06] bg-ink-900/60 px-4 py-6 backdrop-blur-xl md:flex">
      <div className="px-2">
        <Logo />
      </div>

      <nav className="mt-10 flex flex-col gap-1" aria-label="Main">
        {NAV_ITEMS.map(({ page, label, icon: Icon }) => {
          const active = page === current
          return (
            <button
              key={page}
              type="button"
              onClick={() => onNavigate(page)}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition',
                active
                  ? 'bg-white/[0.06] text-ink-100 shadow-[inset_0_1px_0_rgb(255_255_255/0.05)]'
                  : 'text-ink-300 hover:bg-white/[0.03] hover:text-ink-100',
              )}
            >
              <Icon className={cn('size-4', active ? 'text-brand-400' : 'text-ink-400 group-hover:text-ink-300')} />
              {label}
              {page === 'history' && consumedCount > 0 && (
                <span className="ml-auto rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[11px] tabular-nums text-ink-300">
                  {consumedCount}
                </span>
              )}
            </button>
          )
        })}
      </nav>
      <button
        type="button"
        onClick={() => void onLogout()}
        className="mt-auto flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-ink-300 transition hover:bg-rose-500/[0.08] hover:text-rose-200"
      >
        <LogOut className="size-4" /> Logout
      </button>
    </aside>
  )
}
