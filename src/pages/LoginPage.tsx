import { Eye, EyeOff, LockKeyhole, ShieldCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'

interface LoginPageProps {
  onLogin: (username: string, password: string) => Promise<string | null>
}

export function LoginPage({ onLogin }: LoginPageProps) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)

    if (!username.trim() || !password) {
      setError('Enter both your username and password.')
      return
    }

    setSubmitting(true)
    const loginError = await onLogin(username.trim(), password)
    setSubmitting(false)
    if (loginError) setError(loginError)
  }

  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-ink-950 px-4 py-10">
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute -top-48 left-1/2 size-[34rem] -translate-x-1/2 rounded-full bg-brand-600/15 blur-[120px]" />
        <div className="absolute -right-40 bottom-0 size-[26rem] rounded-full bg-accent-400/[0.07] blur-[120px]" />
      </div>

      <section className="surface relative w-full max-w-md rounded-3xl p-6 sm:p-8" aria-labelledby="login-heading">
        <div className="mb-7 flex items-center gap-3">
          <div className="grid size-11 place-items-center rounded-2xl border border-brand-400/20 bg-brand-500/10 text-brand-400">
            <ShieldCheck className="size-5" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-400">Numora</p>
            <h1 id="login-heading" className="mt-1 text-2xl font-semibold tracking-tight text-ink-100">Super Admin Login</h1>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label htmlFor="username" className="mb-2 block text-xs font-medium text-ink-300">Username</label>
            <input
              id="username"
              name="username"
              autoComplete="username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              className="h-12 w-full rounded-xl border border-white/[0.08] bg-ink-950/50 px-4 text-sm text-ink-100 outline-none transition placeholder:text-ink-400 focus:border-brand-400/50 focus:ring-2 focus:ring-brand-500/10"
              placeholder="Enter username"
            />
          </div>

          <div>
            <label htmlFor="password" className="mb-2 block text-xs font-medium text-ink-300">Password</label>
            <div className="relative">
              <LockKeyhole className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-ink-400" />
              <input
                id="password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="h-12 w-full rounded-xl border border-white/[0.08] bg-ink-950/50 pl-11 pr-12 text-sm text-ink-100 outline-none transition placeholder:text-ink-400 focus:border-brand-400/50 focus:ring-2 focus:ring-brand-500/10"
                placeholder="Enter password"
              />
              <button
                type="button"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-ink-400 transition hover:bg-white/[0.06] hover:text-ink-100"
              >
                {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          </div>

          {error && (
            <div role="alert" className="rounded-xl border border-rose-400/20 bg-rose-500/[0.08] px-4 py-3 text-sm text-rose-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="h-12 w-full rounded-xl bg-gradient-to-b from-brand-500 to-brand-600 text-sm font-semibold text-white shadow-[0_10px_28px_-12px_rgb(139_123_255/0.75)] transition active:scale-[0.99] disabled:opacity-60"
          >
            {submitting ? 'Signing in...' : 'Sign in'}
          </button>
        </form>
      </section>
    </main>
  )
}
