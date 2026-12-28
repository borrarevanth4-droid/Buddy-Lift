'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Lock, Eye, EyeOff, Mail, CheckCircle2, AlertCircle, LogOut } from 'lucide-react';
import { useUser } from '@/components/UserProvider';
import PasswordChecklist from '@/components/PasswordChecklist';
import { missingPasswordRules } from '@/utils/passwordRules';
import API_BASE_URL from '@/utils/apiConfig';
import Logo from '@/components/Logo';
import { timeoutSignal } from '@/utils/timeoutSignal';

/**
 * Opened from the "You've been added to BuddyLift" email: the member chooses a password and is
 * signed in, then continues to profile setup. Expired or used links can ask for a new one.
 */
export default function SetPasswordPage() {
  const router = useRouter();
  const { user, fetchUser, handleLogout } = useUser();

  const [token, setToken] = useState('');
  const [state, setState] = useState('checking'); // checking | ready | invalid | done
  const [account, setAccount] = useState({ email: '', fullName: '' });
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [resendEmail, setResendEmail] = useState('');
  const [resendMsg, setResendMsg] = useState('');

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get('token') || '';
    // Keep the one-time token out of the address bar and browser history.
    window.history.replaceState(null, '', '/set-password');
    setToken(t);
    if (!t) { setState('invalid'); return; }
    (async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/auth/set-password/check`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: t }),
          signal: timeoutSignal(20_000),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok) {
          // Members added by email only have the part before @ as a placeholder name.
          const placeholder = (data.email || '').split('@')[0];
          setAccount({ email: data.email, fullName: data.fullName && data.fullName !== placeholder ? data.fullName : '' });
          setState('ready');
        } else {
          setError(data.message || '');
          setState('invalid');
        }
      } catch {
        setError("We couldn't check your link. Please check your connection and reload the page.");
        setState('invalid');
      }
    })();
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setError('');
    const missing = missingPasswordRules(password);
    if (missing.length) return setError(`Password needs ${missing.join(', ')}.`);
    if (password !== confirm) return setError("Passwords don't match.");
    setBusy(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/set-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.message || 'Could not set your password.');
        if (data.code === 'SETUP_LINK_INVALID') setState('invalid');
        setBusy(false);
        return;
      }
      setState('done');
      localStorage.setItem('isLoggedIn', 'true');
      const me = await fetchUser({ fresh: true });
      // New members finish their profile first; the layout also enforces this.
      router.replace(me && !me.resumeParsed && me.role !== 'ADMIN' ? '/onboarding' : me?.role === 'ADMIN' ? '/admin' : '/feed');
    } catch {
      setError('Network error. Please try again.');
      setBusy(false);
    }
  };

  const resend = async (e) => {
    e.preventDefault();
    if (!resendEmail.trim() || busy) return;
    setBusy(true);
    setResendMsg('');
    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/set-password/resend`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: resendEmail.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      setResendMsg(data.message || 'If this email can set a password, a new link is on its way.');
    } catch {
      setResendMsg('Network error. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const input = 'w-full pl-11 pr-12 py-3 bg-white dark:bg-gray-800 border border-cream-medium dark:border-gray-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 transition dark:text-white';

  return (
    <div className="min-h-dvh flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="flex flex-col items-center mb-8">
          <div className="mb-6"><Logo className="h-10" /></div>
          <h1 className="text-2xl font-display font-bold text-charcoal dark:text-white text-center">
            {state === 'invalid' ? 'This link no longer works' : 'Set your password'}
          </h1>
        </div>

        {state === 'checking' && (
          <div className="flex justify-center py-10"><div className="w-8 h-8 border-4 border-forest border-t-transparent rounded-full animate-spin" /></div>
        )}

        {state === 'ready' && (
          <form onSubmit={submit} className="space-y-4">
            <p className="text-sm text-charcoal-muted dark:text-gray-400 text-center">
              Welcome{account.fullName ? `, ${account.fullName}` : ''}! Choose a password for{' '}
              <strong className="text-charcoal dark:text-white break-all">{account.email}</strong>.
            </p>
            {error && <div className="p-3 bg-rose/10 border border-rose/20 text-rose rounded-lg text-sm">{error}</div>}
            <div className="relative">
              <Lock className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-charcoal-muted" />
              <input type={show ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)}
                placeholder="New password" autoComplete="new-password" required autoFocus className={input} />
              <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}
                className="absolute inset-y-0 right-0 pr-4 flex items-center text-charcoal-muted">
                {show ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
              </button>
            </div>
            <div className="relative">
              <Lock className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-charcoal-muted" />
              <input type={show ? 'text' : 'password'} value={confirm} onChange={(e) => setConfirm(e.target.value)}
                placeholder="Confirm password" autoComplete="new-password" required className={input} />
            </div>
            <PasswordChecklist password={password} />
            <button type="submit" disabled={busy}
              className="w-full py-3 px-4 bg-forest hover:bg-forest-light text-white rounded-xl font-medium shadow-md flex items-center justify-center disabled:opacity-70">
              {busy ? <><div className="w-4 h-4 mr-2 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Saving…</> : 'Set password & continue'}
            </button>
          </form>
        )}

        {state === 'done' && (
          <div className="text-center space-y-3 py-6">
            <CheckCircle2 className="mx-auto text-forest" size={40} />
            <p className="font-medium text-charcoal dark:text-white">Password set! Taking you to your profile…</p>
          </div>
        )}

        {state === 'invalid' && (
          <div className="space-y-5">
            <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 text-sm text-amber-800 dark:text-amber-300 flex gap-3">
              <AlertCircle size={18} className="shrink-0 mt-0.5" />
              <span>{error || 'This link has expired or was already used.'} Links work once and expire after 7 days.</span>
            </div>
            <form onSubmit={resend} className="space-y-3">
              <label className="block text-sm font-medium text-charcoal dark:text-white">Get a new link</label>
              <div className="relative">
                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-charcoal-muted" />
                <input type="email" value={resendEmail} onChange={(e) => setResendEmail(e.target.value)} placeholder="Your email address"
                  required className={input.replace('pr-12', 'pr-4')} />
              </div>
              <button type="submit" disabled={busy}
                className="w-full py-3 px-4 bg-forest hover:bg-forest-light text-white rounded-xl font-medium shadow-md disabled:opacity-70">
                {busy ? 'Sending…' : 'Email me a new link'}
              </button>
              {resendMsg && <p className="text-sm text-forest dark:text-sage text-center">{resendMsg}</p>}
            </form>
          </div>
        )}

        <div className="mt-8 flex flex-col items-center gap-3 text-sm">
          <a href="/login" className="tap-target relative font-medium text-forest hover:underline">Back to sign in</a>
          {user && (
            <button type="button" onClick={handleLogout} className="flex items-center gap-1.5 text-charcoal-muted hover:text-charcoal dark:text-gray-400">
              <LogOut size={14} /> Log out of {user.email}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
