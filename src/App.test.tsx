import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const clipboard: string[] = []
vi.mock('./lib/clipboard', () => ({
  copyText: vi.fn(async (text: string) => {
    clipboard.push(text)
    return true
  }),
}))

async function loadApp() {
  vi.resetModules()
  vi.stubGlobal('fetch', vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString()
    if (url === '/api/auth/session') {
      return new Response(JSON.stringify({ user: { id: 'super-admin', username: 'superadmin', role: 'super-admin' } }), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }
    if (url === '/api/auth/logout') {
      return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }
    if (url === '/api/auth/login') {
      const body = JSON.parse(String(init?.body || '{}'))
      return body.password === 'wrong-password'
        ? new Response(JSON.stringify({ error: 'Incorrect username or password.' }), { status: 401, headers: { 'Content-Type': 'application/json' } })
        : new Response(JSON.stringify({ user: { id: 'super-admin', username: body.username, role: 'super-admin' } }), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }
    return new Response(JSON.stringify({}), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }))
  const { default: App } = await import('./App')
  const result = render(<App />)
  await waitFor(() => expect(screen.queryByText('Loading...')).not.toBeInTheDocument())
  return result
}

const card = () => screen.getByRole('region', { name: 'Current pair' })
const shown = () => within(card()).getAllByLabelText(/^DEMO-\d{8}$/).map((element) => element.getAttribute('aria-label'))
const openConsumed = async () => {
  fireEvent.click(screen.getAllByRole('button', { name: /Consumed/ })[0])
  await screen.findByRole('heading', { name: 'Consumed' })
}

beforeEach(() => {
  clipboard.length = 0
  window.location.hash = ''
  localStorage.clear()
})

describe('authenticated test-code dashboard', () => {
  it('shows the dashboard after an authenticated session is restored', async () => {
    await loadApp()
    expect(screen.getAllByText('IMEI').length).toBeGreaterThan(0)
    expect(screen.getAllByRole('button', { name: /Generator/ }).length).toBeGreaterThan(0)
    expect(shown()).toEqual(['DEMO-00078299', 'DEMO-00078300'])
  })

  it('copies individual DEMO identifiers and COPY BOTH correctly', async () => {
    const user = userEvent.setup()
    await loadApp()
    await user.click(screen.getByRole('button', { name: 'Copy code A' }))
    expect(clipboard).toEqual(['DEMO-00078299'])
    await user.click(screen.getByRole('button', { name: /COPY BOTH/ }))
    expect(clipboard.at(-1)).toBe('DEMO-00078299\nDEMO-00078300')
  })

  it('clears consumed DEMO history only after confirmation', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    await loadApp()
    await user.click(screen.getByRole('button', { name: /COPY BOTH/ }))
    await openConsumed()
    await user.click(screen.getByRole('button', { name: /Clear history/ }))
    expect(await screen.findByText('No consumed codes yet.')).toBeInTheDocument()
  })

  it('filters DEMO history and supports clearing search', async () => {
    const user = userEvent.setup()
    await loadApp()
    await user.click(screen.getByRole('button', { name: /COPY BOTH/ }))
    await openConsumed()
    const search = screen.getByRole('searchbox', { name: 'Search consumed codes' })
    await user.type(search, '78300')
    expect(screen.getAllByLabelText(/^DEMO-\d{8}$/)).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: 'Clear search' }))
    expect(search).toHaveValue('')
  })

  it('shows No results found for unmatched DEMO searches', async () => {
    const user = userEvent.setup()
    await loadApp()
    await user.click(screen.getByRole('button', { name: /COPY BOTH/ }))
    await openConsumed()
    await user.type(screen.getByRole('searchbox', { name: 'Search consumed codes' }), 'missing-code')
    expect(screen.getByText('No results found')).toBeInTheDocument()
  })

  it('protects the dashboard and displays login validation', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ user: null }), { status: 401 })))
    vi.resetModules()
    const { default: App } = await import('./App')
    render(<App />)
    expect(await screen.findByRole('heading', { name: 'Super Admin Login' })).toBeInTheDocument()
  })
})
