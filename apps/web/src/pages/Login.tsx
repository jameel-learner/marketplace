/** P1/S1 email OTP sign-in. */
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { ErrorNote, PageHeader } from '../components/ui';

const DEMO_ACCOUNTS = [
  ['ravi.kumar@example.com', 'Seeker: laid-off QA lead'],
  ['meera.iyer@example.com', 'Provider + seeker: cloud architect'],
  ['admin@bridge.example', 'Coordinator: IT'],
];

export function LoginPage() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [devCode, setDevCode] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const qc = useQueryClient();
  const navigate = useNavigate();

  async function requestCode(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await api.requestOtp(email);
      setDevCode(r.devCode ?? null);
      setStep('code');
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { me } = await api.verifyOtp(email, code, 'web');
      qc.setQueryData(['me'], me);
      const isAdmin = me.roles.includes('admin') || me.roles.includes('super_admin');
      navigate(!me.name || me.roles.length === 0 ? '/onboarding' : isAdmin ? '/admin' : me.roles.includes('seeker') ? '/journey' : '/provider');
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-6">
      <PageHeader crumbs={[{ label: 'Sign in' }]} title="Sign in to Bridge" byline="No password: we email you a 6-digit code" />
      {step === 'email' ? (
        <form onSubmit={requestCode} className="card space-y-4">
          <div>
            <label className="label" htmlFor="email">Email</label>
            <input id="email" type="email" required className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <button className="btn-primary w-full" disabled={busy}>Email me a code</button>
          <ErrorNote error={error} />
          <p className="text-xs text-muted">No password. We send a 6-digit code that works for 10 minutes.</p>
        </form>
      ) : (
        <form onSubmit={verify} className="card space-y-4">
          <p className="text-sm">We sent a code to <span className="font-semibold">{email}</span>.</p>
          {devCode && (
            <p className="rounded-[3px] bg-amber-50 px-3 py-2 text-sm text-amber-900">
              Development mode: your code is <span className="font-mono font-bold">{devCode}</span>
            </p>
          )}
          <div>
            <label className="label" htmlFor="code">6-digit code</label>
            <input id="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required className="input font-mono tracking-widest" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
          </div>
          <button className="btn-primary w-full" disabled={busy || code.length !== 6}>Sign in</button>
          <button type="button" className="btn-secondary w-full" onClick={() => (setStep('email'), setCode(''))}>Use another email</button>
          <ErrorNote error={error} />
        </form>
      )}
      <div className="card space-y-2 text-sm">
        <p className="font-semibold">Sample accounts (seeded data)</p>
        {DEMO_ACCOUNTS.map(([addr, label]) => (
          <button key={addr} type="button" className="block w-full text-left text-brand-700 hover:underline" onClick={() => (setEmail(addr!), setStep('email'))}>
            {addr} <span className="text-muted">· {label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
