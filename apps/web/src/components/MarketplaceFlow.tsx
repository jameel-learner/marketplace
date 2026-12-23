/**
 * The marketplace flowchart (2026-11-25, ADR-015) as live UI: the landing "Who are you?"
 * choice, and the flow from donors and recipients through facilitators to training batches
 * and projects, with counts from the public /api/stats.
 * @feature U4 U6 A19
 */
import { Link } from 'react-router';
import { DEFAULT_MATCH_WEIGHTS, type MarketplaceStats, type Me } from '@bridge/shared';
import { useMe } from '../api';
import { stagger, trackSpotlight, useCountUp } from '../lib/motion';
import { ICONS, Icon } from './ui';

/** Where each landing choice leads: the role's page, onboarding to add the role, or sign-in. */
export function choiceTarget(side: 'donor' | 'recipient', me: Me | null | undefined): string {
  const role = side === 'donor' ? 'provider' : 'seeker';
  if (!me) return `/login?as=${side}`;
  if (me.roles.includes(role)) return side === 'donor' ? '/donor' : '/recipient';
  return `/onboarding?as=${side}`;
}

const CHOICE = {
  recipient: { title: 'I need help', sub: 'Job seeker or learner', body: 'A job or internship, new skills, freelance work or your own business', icon: ICONS.hand, ring: 'from-[#fb923c] to-[#e8bd51]' },
  donor: { title: 'I can help', sub: 'Opportunity provider', body: 'Offer training, counselling, mentoring, jobs or internships', icon: ICONS.gift, ring: 'from-[#34d399] to-[#0b8fb0]' },
  mentor: { title: 'Find a mentor', sub: 'Mentors by domain', body: 'Mentoring, counselling and mock interviews from people who made the move', icon: ICONS.spark, ring: 'from-[#7b6cf0] to-[#33c3e8]' },
} as const;

/** Home (U7): the three clear choices from the group's review. */
export function WhoAreYou() {
  const { data: me } = useMe();
  return (
    <div className="space-y-2">
      <p className="text-xs font-bold uppercase tracking-[0.14em] text-white/70">How can Bridge help you?</p>
      <div className="grid gap-3 md:grid-cols-3">
        {(['recipient', 'donor', 'mentor'] as const).map((side, i) => {
          const c = CHOICE[side];
          return (
            <Link
              key={side}
              to={side === 'mentor' ? '/mentors' : choiceTarget(side, me)}
              style={stagger(i, 90)}
              className="animate-in group flex items-center gap-3 rounded-xl border border-white/20 bg-white/10 p-3.5 backdrop-blur-md transition-all duration-200 hover:-translate-y-1 hover:border-white/40 hover:bg-white/20 hover:shadow-xl"
            >
              <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${c.ring} text-white shadow-lg transition-transform duration-300 group-hover:scale-110`}>
                <Icon d={c.icon} className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-bold leading-5 text-white">{c.title}</span>
                <span className="block text-sm font-medium text-[#ffe7a3]">{c.sub}</span>
                <span className="block text-xs leading-4 text-white/75">{c.body}</span>
              </span>
              <span className="text-lg text-white/60 transition-transform group-hover:translate-x-1 group-hover:text-white" aria-hidden="true">→</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

function Count({ n, label }: { n: number | undefined; label: string }) {
  const v = useCountUp(n);
  return (
    <span className="ml-auto shrink-0 text-right">
      <span className="block text-xl font-bold leading-6 text-ink tabular-nums">{n === undefined ? '–' : v}</span>
      <span className="block text-[10px] uppercase tracking-wide text-subtle">{label}</span>
    </span>
  );
}

/** Animated connectors between flowchart rows (decorative; hidden on small screens). */
function Connectors({ converge }: { converge: boolean }) {
  const lines = converge ? [[25, 0, 42, 10], [75, 0, 58, 10]] : [[42, 0, 25, 10], [58, 0, 75, 10]];
  return (
    <svg viewBox="0 0 100 10" preserveAspectRatio="none" className="hidden h-10 w-full md:block" aria-hidden="true">
      {lines.map(([x1, y1, x2, y2]) => (
        <line key={`${x1}-${x2}`} x1={x1} y1={y1} x2={x2} y2={y2} className="flow-line" vectorEffect="non-scaling-stroke" />
      ))}
    </svg>
  );
}

/** "How Bridge works": the flowchart with live counts. Each box opens the matching page. */
export function MarketplaceFlow({ stats: s }: { stats: MarketplaceStats | undefined }) {
  const { data: me } = useMe();
  const recipientItems = [
    { label: 'Personal details', icon: ICONS.user },
    { label: 'Portfolio', icon: ICONS.folder },
    { label: 'Needs: short term', icon: ICONS.bolt },
    { label: 'Needs: long term', icon: ICONS.route },
  ];
  const outcomes = [
    { title: 'Training batches', sub: 'Timeline set per batch', n: s?.batches, icon: ICONS.calendar, to: '/services?type=training', bar: 'from-brand-700 to-[#0b8fb0]' },
    { title: 'Projects to execute', sub: 'Timeline set per project', n: s?.projects, icon: ICONS.flag, to: '/services?type=freelance_project', bar: 'from-sun-700 to-sun-400' },
  ];
  return (
    <div className="animate-in">
      <div className="grid gap-4 md:grid-cols-2">
        <Link
          to={choiceTarget('donor', me)}
          onMouseMove={trackSpotlight}
          className="card card-interactive space-y-3 border-[color-mix(in_srgb,var(--lz-success-fg)_35%,transparent)] bg-[var(--lz-success-bg)]"
        >
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--lz-success-fg)] text-card"><Icon d={ICONS.gift} className="h-5 w-5" /></span>
            <div className="min-w-0 flex-1">
              <p className="font-bold text-[var(--lz-success-fg)]">I can help · Opportunity provider page</p>
              <p className="text-sm text-[var(--lz-success-fg)] opacity-80">Offer jobs, internships, training or mentoring</p>
            </div>
            <Count n={s?.providers} label="opportunity providers" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-line bg-card p-3">
              <p className="flex items-center justify-between text-sm font-semibold text-ink">Offerings <span className="tabular-nums text-subtle">{s?.offerings ?? '–'}</span></p>
              <p className="mt-1 text-xs text-muted">Training modules · Cost · Mentoring · Workshops</p>
            </div>
            <div className="rounded-lg border border-line bg-card p-3">
              <p className="flex items-center justify-between text-sm font-semibold text-ink">Company listings <span className="tabular-nums text-subtle">{s?.listings ?? '–'}</span></p>
              <p className="mt-1 text-xs text-muted">Job opportunities · Paid gigs · Franchises</p>
            </div>
          </div>
        </Link>

        <Link
          to={choiceTarget('recipient', me)}
          onMouseMove={trackSpotlight}
          className="card card-interactive space-y-3 border-[color-mix(in_srgb,var(--lz-removed-fg)_35%,transparent)] bg-[var(--lz-removed-bg)]"
        >
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--lz-removed-fg)] text-card"><Icon d={ICONS.hand} className="h-5 w-5" /></span>
            <div className="min-w-0 flex-1">
              <p className="font-bold text-[var(--lz-removed-fg)]">I need help · Job seeker page</p>
              <p className="text-sm text-[var(--lz-removed-fg)] opacity-80">Find a job, training or a mentor</p>
            </div>
            <Count n={s?.seekers} label="job seekers" />
          </div>
          <ul className="grid grid-cols-2 gap-2">
            {recipientItems.map((it) => (
              <li key={it.label} className="flex items-center gap-2 rounded-lg border border-line bg-card px-3 py-2 text-sm text-ink">
                <Icon d={it.icon} className="h-4 w-4 text-[var(--lz-removed-fg)]" />{it.label}
              </li>
            ))}
          </ul>
        </Link>
      </div>

      <Connectors converge />
      <div className="my-4 md:my-0 md:px-[18%]">
        <div className="card card-interactive flex flex-wrap items-center gap-4 bg-gradient-to-br from-brand-50 to-card" onMouseMove={trackSpotlight}>
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-700 to-[#0b8fb0] text-white shadow-md"><Icon d={ICONS.coordinate} className="h-5 w-5" /></span>
          <div className="min-w-0 flex-1">
            <p className="font-bold text-ink">Facilitators</p>
            <p className="text-sm text-muted">Match opportunity providers and job seekers with explainable scores, then finalize each match.</p>
          </div>
          <span className="flex flex-wrap gap-1.5 text-[11px]">
            <span className="lz-inprogress rounded-full px-2 py-0.5 font-semibold">{Object.keys(DEFAULT_MATCH_WEIGHTS).length} weighted signals</span>
            <span className="lz-new rounded-full px-2 py-0.5 font-semibold">Human recommendation</span>
          </span>
        </div>
      </div>
      <Connectors converge={false} />

      <div className="grid gap-4 md:grid-cols-2">
        {outcomes.map((b, i) => (
          <Link key={b.title} to={b.to} className="card card-interactive animate-in space-y-3" style={stagger(i, 80)} onMouseMove={trackSpotlight}>
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-raised text-brand-700"><Icon d={b.icon} className="h-5 w-5" /></span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-ink">{b.title}</p>
                <p className="text-sm text-muted">{b.sub}</p>
              </div>
              <Count n={b.n} label="running or planned" />
            </div>
            <div className="relative h-1.5 rounded-full bg-raised" aria-hidden="true">
              <div className={`grow-x h-full w-3/5 rounded-full bg-gradient-to-r ${b.bar}`} />
              {[12, 38, 60, 85].map((x, j) => (
                <span
                  key={x}
                  className={`absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-card ${j < 2 ? 'bg-[var(--lz-success-fg)]' : 'bg-card outline outline-1 outline-line'}`}
                  style={{ left: `${x}%` }}
                />
              ))}
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
