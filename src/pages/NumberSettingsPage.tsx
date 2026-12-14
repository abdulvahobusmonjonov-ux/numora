import { Hash, LockKeyhole, RotateCcw, Save, ShieldCheck } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type WheelEvent, type TouchEvent, type KeyboardEvent } from 'react'
import { DEFAULT__SETTINGS, DEMO_PREFIX_PATTERN, saveSettings } from '../lib/identifiers'
import { PageHeader } from '../components/ui/PageHeader'

function DigitColumn({ digit, onChange, label }: { digit: number; onChange: (digit: number) => void; label: string }) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const touchStartY = useRef<number | null>(null)

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTo({ top: digit * 44, behavior: 'smooth' })
  }, [digit])

  const change = (next: number) => onChange((next + 10) % 10)

  const handleWheel = (event: WheelEvent<HTMLDivElement>) => {
    event.preventDefault()
    if (event.deltaY !== 0) change(digit + (event.deltaY > 0 ? 1 : -1))
  }

  const handleTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    if (touchStartY.current === null) return
    const endY = event.changedTouches[0]?.clientY
    if (typeof endY === 'number') {
      const distance = touchStartY.current - endY
      if (Math.abs(distance) > 12) change(digit + (distance > 0 ? 1 : -1))
    }
    touchStartY.current = null
  }

  const handleKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      change(digit - 1)
    } else if (event.key === 'ArrowDown') {
      event.preventDefault()
      change(digit + 1)
    }
  }

  return (
    <div
      ref={scrollRef}
      role="spinbutton"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={9}
      aria-valuenow={digit}
      tabIndex={0}
      onWheel={handleWheel}
      onTouchStart={(event) => { touchStartY.current = event.touches[0]?.clientY ?? null }}
      onTouchEnd={handleTouchEnd}
      onKeyDown={handleKey}
      className="h-[44px] w-10 cursor-ns-resize snap-y snap-mandatory overflow-hidden rounded-lg border border-white/[0.08] bg-ink-950/60 text-center outline-none transition-all focus:border-brand-400/50 focus:ring-2 focus:ring-brand-500/10"
    >
      {Array.from({ length: 10 }, (_, value) => (
        <div key={value} className="grid h-[44px] snap-start place-items-center font-mono text-lg font-semibold text-ink-100 transition-opacity duration-200" aria-hidden="true">
          {value}
        </div>
      ))}
    </div>
  )
}

export function NumberSettingsPage() {
  const [customPrefix, setCustomPrefix] = useState(DEFAULT__SETTINGS.customPrefix)
  const [sequentialSuffix, setSequentialSuffix] = useState(DEFAULT__SETTINGS.sequentialSuffix)
  const [verified, setVerified] = useState(false)
  const [verificationPassword, setVerificationPassword] = useState('')
  const [savePassword, setSavePassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    fetch('/api/settings/numbers', { credentials: 'include' })
      .then((response) => response.ok ? response.json() : null)
      .then((data) => {
        if (!data) return
        if (typeof data.customPrefix === 'string' && DEMO_PREFIX_PATTERN.test(data.customPrefix)) setCustomPrefix(data.customPrefix)
        if (typeof data.sequentialSuffix === 'string') setSequentialSuffix(data.sequentialSuffix.padStart(5, '0').slice(-5))
      })
  }, [])

  const livePreview = `${customPrefix}${sequentialSuffix.padStart(8, '0')}`
  const suffixDigits = Array.from({ length: 5 }, (_, index) => Number(sequentialSuffix[index] ?? '0'))

  const verifyPassword = async (event: FormEvent) => {
    event.preventDefault()
    setMessage(null)
    setSubmitting(true)
    try {
      const response = await fetch('/api/settings/numbers/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ password: verificationPassword }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Password verification failed.')
      setVerified(true)
      setVerificationPassword('')
      setMessage({ tone: 'success', text: 'Super Admin verified.' })
    } catch (error) {
      setMessage({ tone: 'error', text: error instanceof Error ? error.message : 'Password verification failed.' })
    } finally {
      setSubmitting(false)
    }
  }

  const saveNumberSettings = async (event: FormEvent) => {
    event.preventDefault()
    setMessage(null)

    if (!DEMO_PREFIX_PATTERN.test(customPrefix)) {
      setMessage({ tone: 'error', text: 'Prefix must be 2–12 letters followed by a hyphen, e.g. .' })
      return
    }
    if (!/^\d{5}$/.test(sequentialSuffix)) {
      setMessage({ tone: 'error', text: 'Sequential Suffix must contain exactly 5 digits.' })
      return
    }
    if (!savePassword || savePassword !== confirmPassword) {
      setMessage({ tone: 'error', text: 'Enter your password and confirm it before saving.' })
      return
    }

    setSubmitting(true)
    try {
      const response = await fetch('/api/settings/numbers', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ customPrefix, sequentialSuffix, password: savePassword, confirmPassword }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Could not save number settings.')

      const saved = {
        customPrefix: data.customPrefix,
        sequentialSuffix: data.sequentialSuffix,
        customCode: data.customCode,
        startingNumber: data.startingNumber,
        prefix: data.prefix,
      }
      saveSettings(saved)
      localStorage.removeItem('numora:generator')
      setCustomPrefix(saved.customPrefix)
      setSequentialSuffix(saved.sequentialSuffix)
      setSavePassword('')
      setConfirmPassword('')
      setMessage({ tone: 'success', text: 'Number settings saved successfully.' })
    } catch (error) {
      setMessage({ tone: 'error', text: error instanceof Error ? error.message : 'Could not save number settings.' })
    } finally {
      setSubmitting(false)
    }
  }

  const resetSettings = async () => {
    setMessage(null)
    if (!savePassword || savePassword !== confirmPassword) {
      setMessage({ tone: 'error', text: 'Enter and confirm your password before resetting.' })
      return
    }
    setSubmitting(true)
    try {
      const response = await fetch('/api/settings/numbers/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ password: savePassword, confirmPassword }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Could not reset number settings.')
      saveSettings({
        customPrefix: data.customPrefix,
        sequentialSuffix: data.sequentialSuffix,
      })
      localStorage.removeItem('numora:generator')
      setCustomPrefix(data.customPrefix)
      setSequentialSuffix(data.sequentialSuffix)
      setSavePassword('')
      setConfirmPassword('')
      setMessage({ tone: 'success', text: 'Number settings reset to defaults.' })
    } catch (error) {
      setMessage({ tone: 'error', text: error instanceof Error ? error.message : 'Could not reset number settings.' })
    } finally {
      setSubmitting(false)
    }
  }

  if (!verified) {
    return (
      <div className="flex flex-col gap-6 sm:gap-8">
        <PageHeader title="Number Settings" description="Protected Super Admin settings for fictional DEMO/test identifiers." />
        <form onSubmit={verifyPassword} className="surface mx-auto w-full max-w-xl rounded-3xl p-5 sm:p-7">
          <div className="mb-6 flex items-center gap-3">
            <div className="grid size-11 place-items-center rounded-2xl border border-brand-400/15 bg-brand-500/[0.08] text-brand-400"><ShieldCheck className="size-5" /></div>
            <div><p className="font-semibold text-ink-100">Password verification</p><p className="mt-1 text-xs text-ink-400">Verify your Super Admin password to continue.</p></div>
          </div>
          <label htmlFor="verify-number-password" className="mb-2 block text-xs font-medium text-ink-300">Super Admin password</label>
          <input id="verify-number-password" type="password" autoComplete="current-password" value={verificationPassword} onChange={(event) => setVerificationPassword(event.target.value)} className="h-11 w-full rounded-xl border border-white/[0.08] bg-ink-950/50 px-4 text-sm text-ink-100 outline-none focus:border-brand-400/50 focus:ring-2 focus:ring-brand-500/10" />
          {message && <div role="alert" className={message.tone === 'success' ? 'mt-4 rounded-xl border border-emerald-400/20 bg-emerald-500/[0.08] px-4 py-3 text-sm text-emerald-200' : 'mt-4 rounded-xl border border-rose-400/20 bg-rose-500/[0.08] px-4 py-3 text-sm text-rose-200'}>{message.text}</div>}
          <button type="submit" disabled={submitting} className="mt-5 inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-brand-500 to-brand-600 px-5 text-sm font-semibold text-white disabled:opacity-60"><LockKeyhole className="size-4" />{submitting ? 'Verifying...' : 'Verify password'}</button>
        </form>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6 sm:gap-8">
      <PageHeader title="Number Settings" description="Configure fictional DEMO/test identifiers for the Generator." />
      <form onSubmit={saveNumberSettings} className="grid gap-5 lg:grid-cols-2">
        <section className="surface rounded-3xl p-5">
          <div className="mb-5 flex items-center gap-3"><div className="grid size-9 place-items-center rounded-xl border border-brand-400/15 bg-brand-500/[0.08] text-brand-400"><Hash className="size-4" /></div><div><p className="font-semibold text-ink-100">Custom Prefix</p><p className="text-xs text-ink-400">Fictional letter prefix ending in a hyphen</p></div></div>
          <label htmlFor="custom-prefix" className="mb-2 block text-xs font-medium text-ink-300">Custom Prefix</label>
          <input id="custom-prefix" maxLength={13} value={customPrefix} onChange={(event) => setCustomPrefix(event.target.value.toUpperCase().replace(/[^A-Z-]/g, ''))} placeholder="" className="h-11 w-full rounded-xl border border-white/[0.08] bg-ink-950/50 px-4 font-mono text-sm text-ink-100 outline-none focus:border-brand-400/50" />
        </section>

        <section className="surface rounded-3xl p-5">
          <div className="mb-5"><p className="font-semibold text-ink-100">Sequential Suffix</p><p className="mt-1 text-xs text-ink-400">Scroll each digit from 0 to 9</p></div>
          <label className="mb-2 block text-xs font-medium text-ink-300">5-digit suffix</label>
          <div className="flex items-center gap-2" aria-label="Sequential five-digit number selector">
            {suffixDigits.map((digit, index) => (
              <DigitColumn
                key={index}
                digit={digit}
                label={`Suffix digit ${index + 1}`}
                onChange={(nextDigit) => {
                  const digits = [...sequentialSuffix.padStart(5, '0')]
                  digits[index] = String(nextDigit)
                  setSequentialSuffix(digits.join(''))
                }}
              />
            ))}
          </div>
        </section>

        <section className="surface rounded-3xl p-5 lg:col-span-2">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-400">Live Preview</p>
          <div className="mt-2 rounded-xl border border-white/[0.07] bg-ink-950/40 px-4 py-4 font-mono text-lg font-semibold text-accent-400" aria-live="polite">{livePreview}</div>
        </section>

        <section className="surface rounded-3xl p-5 lg:col-span-2">
          <p className="text-sm font-semibold text-ink-100">Confirm changes</p>
          <p className="mt-1 text-xs text-ink-400">Enter and confirm the current Super Admin password.</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div><label htmlFor="number-save-password" className="mb-2 block text-xs font-medium text-ink-300">Password</label><input id="number-save-password" type="password" autoComplete="current-password" value={savePassword} onChange={(event) => setSavePassword(event.target.value)} className="h-11 w-full rounded-xl border border-white/[0.08] bg-ink-950/50 px-4 text-sm text-ink-100 outline-none focus:border-brand-400/50" /></div>
            <div><label htmlFor="number-confirm-password" className="mb-2 block text-xs font-medium text-ink-300">Confirm password</label><input id="number-confirm-password" type="password" autoComplete="current-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className="h-11 w-full rounded-xl border border-white/[0.08] bg-ink-950/50 px-4 text-sm text-ink-100 outline-none focus:border-brand-400/50" /></div>
          </div>
          {message && <div role="status" className={message.tone === 'success' ? 'mt-4 rounded-xl border border-emerald-400/20 bg-emerald-500/[0.08] px-4 py-3 text-sm text-emerald-200' : 'mt-4 rounded-xl border border-rose-400/20 bg-rose-500/[0.08] px-4 py-3 text-sm text-rose-200'}>{message.text}</div>}
          <div className="mt-5 flex flex-wrap gap-3">
            <button type="submit" disabled={submitting} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-brand-500 to-brand-600 px-5 text-sm font-semibold text-white disabled:opacity-60"><Save className="size-4" />Save Settings</button>
            <button type="button" disabled={submitting} onClick={() => void resetSettings()} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] px-5 text-sm font-semibold text-ink-300 disabled:opacity-60"><RotateCcw className="size-4" />Reset to Default</button>
          </div>
        </section>
      </form>
    </div>
  )
}
