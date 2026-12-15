import { KeyRound, LogOut, ShieldCheck } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';

import { PageHeader } from '../components/ui/PageHeader';

export interface AuthUser {
  id: string;
  username: string;
  role: 'super-admin';
}

export function SettingsPage({ user, onLogout }: { user: AuthUser; onLogout: () => Promise<void> }) {
  const [username, setUsername] = useState(user.username);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => setUsername(user.username), [user.username]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setMessage(null);

    if (!username.trim() || !currentPassword) {
      setMessage({ tone: 'error', text: 'Username and current password are required.' });
      return;
    }
    if (newPassword && newPassword.length < 12) {
      setMessage({ tone: 'error', text: 'New password must be at least 12 characters.' });
      return;
    }
    if (newPassword && new TextEncoder().encode(newPassword).length > 72) {
      setMessage({ tone: 'error', text: 'New password must be no more than 72 UTF-8 bytes.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setMessage({ tone: 'error', text: 'New password confirmation does not match.' });
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch('/api/settings/credentials', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ username: username.trim(), currentPassword, newPassword, confirmPassword }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not update credentials.');
      setUsername(data.username);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setMessage({
        tone: 'success',
        text: newPassword
          ? 'Credentials updated successfully. Other active sessions have been signed out.'
          : 'Credentials updated successfully.',
      });
    } catch (error) {
      setMessage({ tone: 'error', text: error instanceof Error ? error.message : 'Could not update credentials.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-6 sm:gap-8">
      <PageHeader title="Settings" description="Manage the Super Admin account and credentials." />

      <form onSubmit={handleSubmit} className="surface rounded-3xl p-5 sm:p-7">
        <div className="mb-6 flex items-center gap-3 border-b border-white/[0.06] pb-5">
          <div className="grid size-10 place-items-center rounded-xl border border-brand-400/15 bg-brand-500/[0.08] text-brand-400">
            <ShieldCheck className="size-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-ink-100">Super Admin</p>
            <p className="mt-0.5 text-xs text-ink-400">Full administrative access</p>
          </div>
        </div>

        <div className="grid gap-5">
          <div>
            <label htmlFor="settings-username" className="mb-2 block text-xs font-medium text-ink-300">
              Username
            </label>
            <input
              id="settings-username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              className="h-11 w-full rounded-xl border border-white/[0.08] bg-ink-950/50 px-4 text-sm text-ink-100 outline-none focus:border-brand-400/50 focus:ring-2 focus:ring-brand-500/10"
            />
          </div>

          <div>
            <label htmlFor="current-password" className="mb-2 block text-xs font-medium text-ink-300">
              Current password
            </label>
            <input
              id="current-password"
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              className="h-11 w-full rounded-xl border border-white/[0.08] bg-ink-950/50 px-4 text-sm text-ink-100 outline-none focus:border-brand-400/50 focus:ring-2 focus:ring-brand-500/10"
            />
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="new-password" className="mb-2 block text-xs font-medium text-ink-300">
                New password
              </label>
              <input
                id="new-password"
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                placeholder="Leave blank to keep current"
                className="h-11 w-full rounded-xl border border-white/[0.08] bg-ink-950/50 px-4 text-sm text-ink-100 outline-none placeholder:text-ink-400 focus:border-brand-400/50 focus:ring-2 focus:ring-brand-500/10"
              />
              <p className="mt-2 text-xs text-ink-400">Use at least 12 characters (maximum 72 UTF-8 bytes).</p>
            </div>
            <div>
              <label htmlFor="confirm-password" className="mb-2 block text-xs font-medium text-ink-300">
                Confirm new password
              </label>
              <input
                id="confirm-password"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                className="h-11 w-full rounded-xl border border-white/[0.08] bg-ink-950/50 px-4 text-sm text-ink-100 outline-none focus:border-brand-400/50 focus:ring-2 focus:ring-brand-500/10"
              />
            </div>
          </div>

          {message && (
            <div
              role="status"
              className={
                message.tone === 'success'
                  ? 'rounded-xl border border-emerald-400/20 bg-emerald-500/[0.08] px-4 py-3 text-sm text-emerald-200'
                  : 'rounded-xl border border-rose-400/20 bg-rose-500/[0.08] px-4 py-3 text-sm text-rose-200'
              }
            >
              {message.text}
            </div>
          )}

          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-brand-500 to-brand-600 px-5 text-sm font-semibold text-white disabled:opacity-60"
            >
              <KeyRound className="size-4" />
              {submitting ? 'Saving...' : 'Save changes'}
            </button>
            <button
              type="button"
              onClick={() => void onLogout()}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-rose-400/20 bg-rose-500/[0.08] px-5 text-sm font-semibold text-rose-200"
            >
              <LogOut className="size-4" />
              Logout
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}