import type { ReactNode } from 'react'
import type { Page } from '../../types'
import { MobileHeader } from './MobileHeader'
import { MobileNav } from './MobileNav'
import { Sidebar } from './Sidebar'

interface AppShellProps {
  page: Page
  onNavigate: (page: Page) => void
  consumedCount: number
  onLogout: () => Promise<void>
  children: ReactNode
}

export function AppShell({ page, onNavigate, consumedCount, onLogout, children }: AppShellProps) {
  return (
    <div className="relative flex min-h-dvh">
      <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-40 left-1/3 size-[36rem] rounded-full bg-brand-600/15 blur-[120px]" />
        <div className="absolute top-1/2 -right-40 size-[28rem] rounded-full bg-accent-400/[0.07] blur-[120px]" />
      </div>

      <Sidebar current={page} onNavigate={onNavigate} consumedCount={consumedCount} onLogout={onLogout} />

      <div className="relative flex min-w-0 flex-1 flex-col">
        <MobileHeader />
        <main className="mx-auto w-full max-w-3xl flex-1 px-4 pt-6 pb-28 sm:px-6 md:px-10 md:py-12">{children}</main>
      </div>

      <MobileNav current={page} onNavigate={onNavigate} consumedCount={consumedCount} />
    </div>
  )
}
