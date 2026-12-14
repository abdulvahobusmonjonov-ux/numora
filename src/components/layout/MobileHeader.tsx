import { Logo } from './Logo'

export function MobileHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-ink-950/80 px-4 py-3 backdrop-blur-xl md:hidden">
      <Logo />
    </header>
  )
}
