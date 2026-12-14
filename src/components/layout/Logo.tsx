export function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <div className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-accent-400 shadow-lg shadow-brand-500/30">
        <span className="text-[11px] font-bold tracking-tight text-ink-950">IM</span>
      </div>
      <div className="leading-tight">
        <p className="text-sm font-semibold tracking-[0.2em] text-ink-100">IMEI</p>
        <p className="text-[11px] text-ink-400">Test code generator</p>
      </div>
    </div>
  )
}
