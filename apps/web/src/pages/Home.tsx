/** Space overview / landing page. @feature U4 */
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { DEFAULT_MATCH_WEIGHTS, FLOWS, TRACKS } from '@bridge/shared';
import { api, useMe, useSkillNames } from '../api';
import { ICONS, Icon, Loading, SectionHeading, ServiceCard } from '../components/ui';
import { stagger, trackSpotlight, useCountUp } from '../lib/motion';

const TRACK_ICON: Record<string, string> = {
  genai: ICONS.spark,
  'ai-quality': ICONS.shield,
  security: ICONS.lock,
  embedded: ICONS.cpu,
  data: ICONS.chart,
  'test-automation': ICONS.flask,
};
/** Track hues reuse the validated categorical slots (fixed order). */
const TRACK_HUE = ['var(--t-1)', 'var(--t-7)', 'var(--t-8)', 'var(--t-3)', 'var(--t-2)', 'var(--t-5)'];

const STEPS = [
  { title: 'Tell us where you stand', body: 'Laid off, at risk, switching domain or freelancing: a two-minute intake captures your goal and skill gaps.', icon: ICONS.journey },
  { title: 'A coordinator lines up your path', body: 'Explainable matching ranks training, mentoring, jobs and gigs. A human coordinator recommends the best fit.', icon: ICONS.coordinate },
  { title: 'Learn from people who made it', body: 'Every service is run by a practitioner who survived the same disruption, and every outcome is verified.', icon: ICONS.heart },
];

function HeroStat({ label, value }: { label: string; value: number | undefined }) {
  const n = useCountUp(value);
  return (
    <div className="rounded-xl border border-white/15 bg-white/10 p-4 backdrop-blur-sm transition-transform duration-200 hover:-translate-y-0.5 hover:bg-white/15">
      <p className="text-3xl font-extrabold tracking-tight text-white tabular-nums">{value === undefined ? '–' : n}</p>
      <p className="mt-1 text-xs font-medium text-white/75">{label}</p>
    </div>
  );
}

export function HomePage() {
  const { data: me } = useMe();
  const stats = useQuery({ queryKey: ['stats'], queryFn: api.stats });
  const services = useQuery({ queryKey: ['services', 'home'], queryFn: () => api.services({ industry: 'it' }) });
  const skillNames = useSkillNames('it');
  const s = stats.data;
  const trackCount = (id: string) => s?.tracks.find((t) => t.id === id)?.services;

  const flows = Object.values(FLOWS);
  const engineering = [
    { icon: ICONS.route, title: `${flows.length} audited state machines`, body: `${flows.reduce((a, f) => a + f.states.length, 0)} states and ${flows.reduce((a, f) => a + f.transitions.length, 0)} role-checked transitions, one source of truth shared by API, web and mobile.` },
    { icon: ICONS.spark, title: 'Explainable matching', body: `${Object.keys(DEFAULT_MATCH_WEIGHTS).length} weighted signals, tunable per industry, with a plain-English reason behind every recommendation.` },
    { icon: ICONS.globe, title: 'Edge-native on Cloudflare', body: 'One Worker serves the API and app from the edge, with SQLite (D1) storage and a cold start of about 13 ms.' },
    { icon: ICONS.check, title: 'Docs that cannot drift', body: 'Every feature has an ID. CI fails if code, docs or workflow tables disagree.' },
  ];

  return (
    <article>
      {/* ── Hero ─────────────────────────────────────────────────────────── */}
      <section className="hero animate-in -mx-4 mb-10 px-6 py-10 md:mx-0 md:rounded-2xl md:px-10 md:py-12">
        <div className="blob h-72 w-72 bg-[#33c3e8]" style={{ top: '-80px', right: '8%' }} />
        <div className="blob h-64 w-64 bg-sun-400" style={{ bottom: '-90px', right: '30%', animationDelay: '-5s' }} />
        <div className="blob h-56 w-56 bg-[#7b6cf0]" style={{ top: '20%', left: '-60px', animationDelay: '-9s', opacity: 0.35 }} />
        <div className="hero-grid" />
        <div className="grid items-center gap-10 lg:grid-cols-[1.25fr_1fr]">
          <div className="space-y-5">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-white/90 backdrop-blur-sm">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sun-400" /> Live marketplace for IT, with Civil and Manufacturing pilots
            </span>
            <h1 className="text-4xl font-extrabold leading-[1.1] tracking-tight text-white md:text-5xl">
              Disruption took the job.<br />
              <span className="text-gradient">People who adapted help you take the next one.</span>
            </h1>
            <p className="max-w-xl text-[16px] leading-7 text-white/80">
              Bridge pairs professionals hit by automation with practitioners who already made the leap, through curated
              training, mentoring, job openings and paid freelance work, all coordinated by humans.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                to={me ? (me.roles.includes('seeker') ? '/journey' : me.roles.includes('provider') ? '/provider' : '/admin') : '/login'}
                className="btn h-10 bg-white px-5 text-[15px] font-semibold text-[#024f86] shadow-lg hover:-translate-y-0.5 hover:shadow-xl"
              >
                {me ? 'Continue your journey →' : 'Get started →'}
              </Link>
              <Link to="/services" className="btn h-10 border border-white/30 bg-white/10 px-5 text-[15px] font-semibold text-white backdrop-blur-sm hover:bg-white/20">Browse services</Link>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <HeroStat label="Published services" value={s?.publishedServices} />
            <HeroStat label="Practitioners giving back" value={s?.providers} />
            <HeroStat label="People being helped" value={s?.seekers} />
            <HeroStat label="Verified outcomes" value={s?.verifiedOutcomes} />
          </div>
        </div>
      </section>

      {/* ── Tracks ───────────────────────────────────────────────────────── */}
      <SectionHeading aside={<span className="text-xs text-subtle">Where disruption is creating demand</span>}>Explore by track</SectionHeading>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {TRACKS.map((t, i) => {
          const hue = TRACK_HUE[i]!;
          return (
            <Link key={t.id} to={`/services?track=${t.id}`} onMouseMove={trackSpotlight} style={stagger(i, 60)} className="card card-interactive animate-in group flex items-center gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl transition-transform duration-300 group-hover:rotate-3 group-hover:scale-110" style={{ background: `color-mix(in srgb, ${hue} 15%, transparent)`, color: hue }}>
                <Icon d={TRACK_ICON[t.id] ?? ICONS.spark} className="h-6 w-6" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-ink group-hover:text-brand-700">{t.label}</span>
                <span className="block truncate text-xs text-subtle">{t.blurb}</span>
              </span>
              <span className="text-right">
                <span className="block text-xl font-bold text-ink tabular-nums">{trackCount(t.id) ?? '–'}</span>
                <span className="block text-[10px] uppercase tracking-wide text-subtle">services</span>
              </span>
            </Link>
          );
        })}
      </div>

      {/* ── How it works ─────────────────────────────────────────────────── */}
      <SectionHeading>How it works</SectionHeading>
      <ol className="relative grid gap-4 md:grid-cols-3">
        <span className="absolute left-[16%] right-[16%] top-9 hidden h-0.5 bg-gradient-to-r from-brand-700 via-[#0b8fb0] to-sun-400 opacity-40 md:block" aria-hidden="true" />
        {STEPS.map((st, i) => (
          <li key={st.title} className="card animate-in relative text-center" style={stagger(i, 90)}>
            <span className="relative mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-brand-700 to-[#0b8fb0] text-white shadow-md ring-4 ring-card">
              <Icon d={st.icon} className="h-5 w-5" />
            </span>
            <p className="overline">Step {i + 1}</p>
            <h3 className="mt-1 font-semibold">{st.title}</h3>
            <p className="mt-1 text-sm text-muted">{st.body}</p>
          </li>
        ))}
      </ol>

      {/* ── Open now ─────────────────────────────────────────────────────── */}
      <SectionHeading aside={<Link to="/services" className="page-link text-sm">View all services →</Link>}>Open now</SectionHeading>
      {services.isLoading ? (
        <Loading variant="cards" count={6} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {services.data?.services.slice(0, 6).map((sv, i) => <ServiceCard key={sv.id} service={sv} skillNames={skillNames} index={i} />)}
        </div>
      )}

      {/* ── Engineering strip ───────────────────────────────────────────── */}
      <SectionHeading aside={<span className="text-xs text-subtle">Numbers computed live from the running system</span>}>Built like enterprise software</SectionHeading>
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
        {engineering.map((e, i) => (
          <div key={e.title} className="card card-interactive animate-in" style={stagger(i, 70)} onMouseMove={trackSpotlight}>
            <span className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-700"><Icon d={e.icon} className="h-5 w-5" /></span>
            <p className="font-semibold text-ink">{e.title}</p>
            <p className="mt-1 text-sm text-muted">{e.body}</p>
          </div>
        ))}
      </div>
    </article>
  );
}
