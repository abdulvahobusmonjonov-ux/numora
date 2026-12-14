import { CheckCircle2, Info, X, XCircle } from 'lucide-react'
import type { ToastItem, ToastTone } from '../../context/ToastContext'
import { cn } from '../../lib/format'

const toneStyles: Record<ToastTone, { icon: typeof Info; className: string }> = {
  success: { icon: CheckCircle2, className: 'text-emerald-300' },
  error: { icon: XCircle, className: 'text-rose-300' },
  info: { icon: Info, className: 'text-brand-400' },
}

interface ToastViewportProps {
  toasts: ToastItem[]
  onDismiss: (id: number) => void
}

export function ToastViewport({ toasts, onDismiss }: ToastViewportProps) {
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex flex-col items-center gap-2 px-4 md:bottom-6 md:right-6 md:left-auto md:items-end"
    >
      {toasts.map((toast) => {
        const { icon: Icon, className } = toneStyles[toast.tone]
        return (
          <div
            key={toast.id}
            role="status"
            className="pointer-events-auto flex w-full max-w-sm animate-toast-in items-start gap-3 rounded-2xl border border-white/10 bg-ink-850/90 p-3.5 shadow-2xl shadow-black/50 backdrop-blur-xl"
          >
            <Icon className={cn('mt-0.5 size-5 shrink-0', className)} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-ink-100">{toast.title}</p>
              {toast.description && (
                <p className="mt-0.5 truncate font-mono text-xs text-ink-400">{toast.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
              className="rounded-md p-0.5 text-ink-400 transition hover:bg-white/5 hover:text-ink-100"
            >
              <X className="size-4" />
            </button>
          </div>
        )
      })}
    </div>
  )
}
