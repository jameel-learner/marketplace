/**
 * P1/S1 email OTP sign-in. While demo login is on (T6; local dev only since the launch) sample accounts are listed
 * and sign in with one click. In production they are not listed (ADR-032); Help shows the examples instead.
 * @feature P1 S1 T6 U6
 */
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Me } from '@bridge/shared';
import { api, homeFor } from '../api';
import { ErrorNote, PageHeader, Panel } from '../components/ui';
import { useHelp } from '../modules/help/HelpDrawer';

/** Grouped by scenario so each part of the marketplace can be tried in one click. */
const DEMO_ACCOUNTS: { group: string; accounts: [string, string][] }[] = [
  {
    group: 'Facilitators',
    accounts: [
      ['admin@bridge.example', 'Ayesha Siddiqui, IT facilitator'],
      ['pilots@bridge.example', 'Imran Qureshi, Civil and Manufacturing pilots'],
    ],
  },
  {
    group: 'GenAI',
    accounts: [
      ['bilal.chaudhry@example.com', 'Job seeker: laid-off Java dev building GenAI apps'],
      ['ibrahim.lodhi@example.com', 'Job seeker: graduate with a paid RAG gig'],
      ['zainab.hashmi@example.com', 'Provider: GenAI trainer (LLM foundations, RAG)'],
      ['hamza.siddiqui@example.com', 'Provider: Qalam AI Labs listings (jobs, gig, franchise)'],
      ['omar.abdullah@example.com', 'Provider: 8-week GenAI app build programme'],
    ],
  },
  {
    group: 'QA guardrails',
    accounts: [
      ['mehwish.akhtar@example.com', 'Job seeker: QA analyst switching to LLM QA'],
      ['kamran.baig@example.com', 'Job seeker: manual tester to AI red teaming'],
      ['rukhsar.begum@example.com', 'Provider: evals and guardrails trainer'],
    ],
  },
  {
    group: 'Embedded and cybersecurity',
    accounts: [
      ['faisal.nadeem@example.com', 'Job seeker: automotive firmware engineer'],
      ['samina.qadri@example.com', 'Job seeker: network admin to cloud security'],
      ['yusuf.patel@example.com', 'Provider: Embedded C + RTOS (service awaiting approval)'],
      ['salman.rizvi@example.com', 'Provider: cloud security and AppSec'],
    ],
  },
  {
    group: 'Classic IT',
    accounts: [
      ['rizwan.khan@example.com', 'Job seeker: laid-off QA lead on the SDET track'],
      ['junaid.malik@example.com', 'Job seeker: .NET freelancer launching a franchise'],
      ['mariam.iqbal@example.com', 'Provider and job seeker: cloud architect'],
    ],
  },
];

export function LoginPage() {
  // Sample accounts matching the landing-page choice are listed first.
  const rank = (g: (typeof DEMO_ACCOUNTS)[number]) => {
    const want = as === 'donor' ? 'Provider' : as === 'recipient' ? 'Job seeker' : null;
    return want ? g.accounts.filter(([, l]) => l.startsWith(want)).length : 0;
  };
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [devCode, setDevCode] = useState<string | null>(null);
  const [delivery, setDelivery] = useState<{ to?: string; demo: boolean } | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const qc = useQueryClient();
  const help = useHelp();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const as = params.get('as') === 'donor' ? 'donor' : params.get('as') === 'recipient' ? 'recipient' : null;
  const config = useQuery({ queryKey: ['auth-config'], queryFn: api.authConfig, staleTime: 5 * 60_000 });
  const demo = config.data?.demoLogin ?? false;
  const isSeed = (addr: string) => (config.data?.seedDomains ?? []).includes(addr.split('@')[1]?.toLowerCase() ?? '');

  /** Follows the landing-page choice when the account has that role; new accounts carry it into onboarding. */
  function landing(me: Me) {
    qc.setQueryData(['me'], me);
    // Back to where the person came from (e.g. a referral invite link); same-site paths only.
    const next = params.get('next');
    if (next && next.startsWith('/') && !next.startsWith('//')) return navigate(next);
    const home = homeFor(me);
    if (home === '/onboarding') return navigate(as ? `/onboarding?as=${as}` : '/onboarding');
    if (as === 'donor' && me.roles.includes('provider')) return navigate('/donor');
    if (as === 'recipient' && me.roles.includes('seeker')) return navigate('/recipient');
    navigate(home);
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
      <img src="/logo.svg" alt="Bridge: seekers and providers" className="mx-auto h-36 w-auto dark:hidden" width={122} height={144} />
      <img src="/logo-dark.svg" alt="Bridge: seekers and providers" className="mx-auto hidden h-36 w-auto dark:block" width={122} height={144} />
      <PageHeader
        crumbs={[{ label: 'Sign in' }]}
        title={as === 'donor' ? 'Sign in: I can help' : as === 'recipient' ? 'Sign in: I need help' : 'Sign in to Bridge'}
        byline={as === 'donor' ? 'Opportunity providers: offerings, jobs, internships and training. No password, we email you a code.' : as === 'recipient' ? 'Job seekers and learners: share your needs and get matched. No password, we email you a code.' : 'No password: we email you a 6-digit code'}
      />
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
      {/* Sample accounts are listed only while demo login is on (local dev); in production they live inside Help (ADR-032). */}
      {demo ? (
      <div className="card space-y-3 text-sm">
        <div>
          <p className="font-semibold">Sample accounts</p>
          <p className="text-xs text-subtle">Click one to sign in straight away and see that person's dashboard.</p>
        </div>
        {[...DEMO_ACCOUNTS].sort((a, b) => rank(b) - rank(a)).map((g) => (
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
      ) : (
        <p className="text-center text-sm text-muted">
          Want to see how Bridge works first? <button type="button" className="text-brand-700 hover:underline" onClick={() => help?.openHelp()}>Open Help</button> for a guided tour with examples.
        </p>
      )}
    </div>
  );
}
