/**
 * P1/S1 email OTP sign-in. Sample accounts send their code to the demo inbox (N1), or,
 * while demo login is on (T6, temporary), sign in with one click and no code.
 * @feature P1 S1 T6
 */
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Me } from '@bridge/shared';
import { api } from '../api';
import { ErrorNote, PageHeader, Panel } from '../components/ui';

/** Grouped by scenario so each part of the marketplace can be tried in one click. */
const DEMO_ACCOUNTS: { group: string; accounts: [string, string][] }[] = [
  {
    group: 'Coordinators',
    accounts: [
      ['admin@bridge.example', 'Ayesha Siddiqui, IT coordinator'],
      ['pilots@bridge.example', 'Imran Qureshi, Civil and Manufacturing pilots'],
    ],
  },
  {
    group: 'GenAI',
    accounts: [
      ['bilal.chaudhry@example.com', 'Seeker: laid-off Java dev building GenAI apps'],
      ['ibrahim.lodhi@example.com', 'Seeker: graduate with a paid RAG gig'],
      ['zainab.hashmi@example.com', 'Provider: GenAI trainer (LLM foundations, RAG)'],
      ['omar.abdullah@example.com', 'Provider: 8-week GenAI app build programme'],
    ],
  },
  {
    group: 'QA guardrails',
    accounts: [
      ['mehwish.akhtar@example.com', 'Seeker: QA analyst switching to LLM QA'],
      ['kamran.baig@example.com', 'Seeker: manual tester to AI red teaming'],
      ['rukhsar.begum@example.com', 'Provider: evals and guardrails trainer'],
    ],
  },
  {
    group: 'Embedded and cybersecurity',
    accounts: [
      ['faisal.nadeem@example.com', 'Seeker: automotive firmware engineer'],
      ['samina.qadri@example.com', 'Seeker: network admin to cloud security'],
      ['yusuf.patel@example.com', 'Provider: Embedded C + RTOS (service awaiting approval)'],
      ['salman.rizvi@example.com', 'Provider: cloud security and AppSec'],
    ],
  },
  {
    group: 'Classic IT',
    accounts: [
      ['rizwan.khan@example.com', 'Seeker: laid-off QA lead on the SDET track'],
      ['mariam.iqbal@example.com', 'Provider and seeker: cloud architect'],
    ],
  },
];

export function LoginPage() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [devCode, setDevCode] = useState<string | null>(null);
  const [delivery, setDelivery] = useState<{ to?: string; demo: boolean } | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const config = useQuery({ queryKey: ['auth-config'], queryFn: api.authConfig, staleTime: 5 * 60_000 });
  const demo = config.data?.demoLogin ?? false;
  const isSeed = (addr: string) => (config.data?.seedDomains ?? []).includes(addr.split('@')[1]?.toLowerCase() ?? '');

  function landing(me: Me) {
    qc.setQueryData(['me'], me);
    const isAdmin = me.roles.includes('admin') || me.roles.includes('super_admin');
    navigate(!me.name || me.roles.length === 0 ? '/onboarding' : isAdmin ? '/admin' : me.roles.includes('seeker') ? '/journey' : '/provider');
  }

  /** Sample account: one-click demo login when on, otherwise the normal code flow. */
  async function signInAs(address: string) {
    if (!demo || !isSeed(address)) return sendCode(address);
    setBusy(true);
    setError(null);
    setEmail(address);
    try {
      const { me } = await api.demoLogin(address, 'web');
      landing(me);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  async function sendCode(address: string) {
    setBusy(true);
    setError(null);
    setEmail(address);
    try {
      const r = await api.requestOtp(address);
      setDevCode(r.devCode ?? null);
      setDelivery({ to: r.deliveredTo, demo: r.demo ?? false });
      setCode('');
      setStep('code');
    } catch (err) {
      setError(err);
      setStep('email');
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
      landing(me);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <PageHeader crumbs={[{ label: 'Sign in' }]} title="Sign in to Bridge" byline="No password: we email you a 6-digit code" />
      {step === 'email' ? (
        <form onSubmit={(e) => (e.preventDefault(), signInAs(email))} className="card space-y-4">
          <div>
            <label className="label" htmlFor="email">Email</label>
            <input id="email" type="email" required className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <button className="btn-primary w-full" disabled={busy}>{busy ? 'Sending…' : 'Email me a code'}</button>
          <ErrorNote error={error} />
          <p className="text-xs text-muted">No password. We send a 6-digit code that works for 10 minutes.</p>
        </form>
      ) : (
        <form onSubmit={verify} className="card space-y-4">
          <p className="text-sm">Signing in as <span className="font-semibold">{email}</span>.</p>
          {devCode ? (
            <Panel tone="note">Development mode: your code is <span className="font-mono font-bold">{devCode}</span></Panel>
          ) : delivery?.demo ? (
            <Panel>
              This is a sample account, so the code was sent to the <strong>demo inbox</strong> <span className="font-mono">{delivery.to}</span>.
            </Panel>
          ) : (
            <Panel>We sent a code to <span className="font-mono">{delivery?.to ?? email}</span>. Check your inbox and spam folder.</Panel>
          )}
          <div>
            <label className="label" htmlFor="code">6-digit code</label>
            <input id="code" autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={6} required className="input font-mono tracking-widest" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
          </div>
          <button className="btn-primary w-full" disabled={busy || code.length !== 6}>Sign in</button>
          <button type="button" className="btn-secondary w-full" onClick={() => (setStep('email'), setCode(''))}>Use another email</button>
          <ErrorNote error={error} />
        </form>
      )}
      {demo && (
        <Panel tone="note">
          <strong>Demo mode:</strong> sample accounts sign in without a code so each dashboard can be explored. Real email addresses still get a sign-in code.
        </Panel>
      )}
      <div className="card space-y-3 text-sm">
        <div>
          <p className="font-semibold">Sample accounts</p>
          <p className="text-xs text-subtle">{demo ? "Click one to sign in straight away and see that person's dashboard." : 'Click one to send its sign-in code. Sample-account codes go to the Bridge demo inbox.'}</p>
        </div>
        {DEMO_ACCOUNTS.map((g) => (
          <div key={g.group}>
            <p className="overline mb-1">{g.group}</p>
            {g.accounts.map(([addr, label]) => (
              <button key={addr} type="button" disabled={busy} className="block w-full rounded-[3px] px-1 py-0.5 text-left text-brand-700 hover:bg-hover disabled:opacity-50" onClick={() => signInAs(addr)}>
                {addr} <span className="text-muted">· {label}</span>
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
