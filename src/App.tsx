import { useEffect, useState } from 'react'
import { AppShell } from './components/layout/AppShell'
import { NumoraProvider, useNumora } from './context/NumoraContext'
import { ToastProvider } from './context/ToastContext'
import { GeneratorPage } from './pages/GeneratorPage'
import { HistoryPage } from './pages/HistoryPage'
import { LoginPage } from './pages/LoginPage'
import { SettingsPage, type AuthUser } from './pages/SettingsPage'
import { NumberSettingsPage } from './pages/NumberSettingsPage'
import type { Page } from './types'

const pageFromHash = (): Page => {
  if (window.location.hash === '#/history') return 'history'
  if (window.location.hash === '#/settings') return 'settings'
  if (window.location.hash === '#/number-settings') return 'number-settings'
  return 'generator'
}

function Routes({ user, onLogout }: { user: AuthUser; onLogout: () => Promise<void> }) {
  const { history } = useNumora()
  const [page, setPage] = useState<Page>(pageFromHash)

  useEffect(() => {
    const onHash = () => setPage(pageFromHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const navigate = (next: Page) => {
    window.location.hash = next === 'history' ? '/history' : next === 'settings' ? '/settings' : next === 'number-settings' ? '/number-settings' : '/'
    window.scrollTo({ top: 0 })
  }

  return (
    <AppShell page={page} onNavigate={navigate} consumedCount={history.length} onLogout={onLogout}>
      {page === 'generator' ? <GeneratorPage /> : page === 'history' ? <HistoryPage /> : page === 'number-settings' ? <NumberSettingsPage /> : <SettingsPage user={user} onLogout={onLogout} />}
    </AppShell>
  )
}

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [checkingSession, setCheckingSession] = useState(true)

  useEffect(() => {
    fetch('/api/auth/session', { credentials: 'include' })
      .then((response) => (response.ok ? response.json() : { user: null }))
      .then((data) => setUser(data.user))
      .catch(() => setUser(null))
      .finally(() => setCheckingSession(false))
  }, [])

  const login = async (username: string, password: string): Promise<string | null> => {
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ username, password }),
      })
      // A non-JSON reply (e.g. Vite's own 404, or a proxy error when the API server is down)
      // must not be reported as a network failure.
      const data = await response.json().catch(() => null)
      if (!response.ok) {
        if (data?.error) return data.error
        return response.status >= 500
          ? 'Unable to reach the authentication server. Is the API server running?'
          : `Login failed (HTTP ${response.status}).`
      }
      setUser(data.user)
      window.location.hash = '/'
      return null
    } catch {
      return 'Unable to reach the authentication server.'
    }
  }

  const logout = async () => {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' })
    setUser(null)
    window.location.hash = ''
  }

  if (checkingSession) {
    return <main className="grid min-h-dvh place-items-center bg-ink-950 text-sm text-ink-400">Loading...</main>
  }

  if (!user) return <LoginPage onLogin={login} />

  return (
    <ToastProvider>
      <NumoraProvider>
        <Routes user={user} onLogout={logout} />
      </NumoraProvider>
    </ToastProvider>
  )
}
