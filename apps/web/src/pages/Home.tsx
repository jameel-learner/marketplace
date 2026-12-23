/**
 * Landing page (flowchart: "Landing page · Who are you?"): the donor / recipient choice,
 * the marketplace flow drawn with live counts, tracks, open services and the engineering strip.
 * @feature U4 U6 A19
 */
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { DEFAULT_MATCH_WEIGHTS, FLOWS, TRACKS } from '@bridge/shared';
import { api, homeFor, useMe, useSkillNames } from '../api';
import { MarketplaceFlow, WhoAreYou } from '../components/MarketplaceFlow';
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
              training, mentoring, jobs, paid gigs and franchises, matched and run as batches and projects by human facilitators.
            </p>
            <WhoAreYou />
            <p className="text-xs text-white/70">
              {me ? (
                <>Signed in as {me.name ?? me.email}. <Link to={homeFor(me)} className="font-semibold text-white underline-offset-2 hover:underline">Open my page →</Link></>
              ) : (
                <>Facilitator? <Link to="/login" className="font-semibold text-white underline-offset-2 hover:underline">Sign in</Link> · or <Link to="/services" className="font-semibold text-white underline-offset-2 hover:underline">browse services</Link> first</>
              )}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <HeroStat label="Published services" value={s?.publishedServices} />
            <HeroStat label="Opportunity providers" value={s?.providers} />
            <HeroStat label="Job seekers and learners" value={s?.seekers} />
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

      {/* ── How Bridge works: the marketplace flowchart, with live counts ── */}
      <SectionHeading aside={<span className="text-xs text-subtle">Live counts from the running marketplace</span>}>How Bridge works</SectionHeading>
      <MarketplaceFlow stats={s} />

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
