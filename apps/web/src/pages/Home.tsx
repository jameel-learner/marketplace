/**
 * Home (U7, from the group's review): what Bridge does, three clear choices ("I need help", "I can help", "Find a
 * mentor"), how it works in three steps, live numbers, and what is open now. Advanced pages sit behind the menu.
 * @feature U4 U6 U7
 */
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { api, homeFor, useMe, useSkillNames } from '../api';
import { WhoAreYou } from '../components/MarketplaceFlow';
import { ICONS, Icon, SectionHeading, ServiceCard } from '../components/ui';
import { stagger, useCountUp } from '../lib/motion';

function HeroStat({ label, value }: { label: string; value: number | undefined }) {
  const n = useCountUp(value);
  return (
    <div className="rounded-xl border border-white/15 bg-white/10 p-4 backdrop-blur-sm">
      <p className="text-3xl font-extrabold tracking-tight text-white tabular-nums">{value === undefined ? '–' : n}</p>
      <p className="mt-1 text-xs font-medium text-white/75">{label}</p>
    </div>
  );
}

const STEPS = [
  { icon: ICONS.hand, title: 'Tell us what you need, or what you can give', body: 'Register with just your email. Job seekers and learners share their needs; opportunity providers describe what they offer.' },
  { icon: ICONS.coordinate, title: 'A facilitator checks and matches', body: 'Every service and opportunity is checked before it is published. Matches come with plain reasons, and a person follows up.' },
  { icon: ICONS.spark, title: 'Learn, get placed, then help the next person', body: 'Join a training batch, a mentor or a job. Later, many people come back to help others the way they were helped.' },
];

export function HomePage() {
  const { data: me } = useMe();
  const stats = useQuery({ queryKey: ['stats'], queryFn: api.stats });
  const open = useQuery({ queryKey: ['services', 'home'], queryFn: () => api.services({ industry: 'it' }) });
  const skillNames = useSkillNames('it');
  const s = stats.data;
  const openNow = open.data?.services.slice(0, 3) ?? [];

  return (
    <article>
      <section className="hero animate-in -mx-4 mb-10 px-6 py-10 md:mx-0 md:rounded-2xl md:px-10 md:py-12">
        <div className="blob h-72 w-72 bg-[#33c3e8]" style={{ top: '-80px', right: '8%' }} />
        <div className="blob h-64 w-64 bg-sun-400" style={{ bottom: '-90px', right: '30%', animationDelay: '-5s' }} />
        <div className="hero-grid" />
        <div className="grid items-center gap-8 lg:grid-cols-[1.4fr_1fr]">
          <div className="space-y-4">
            <h1 className="text-4xl font-extrabold leading-[1.1] tracking-tight text-white md:text-5xl">
              Disruption took the job.<br />
              <span className="text-gradient">People who adapted help you take the next one.</span>
            </h1>
            <p className="max-w-xl text-[16px] leading-7 text-white/80">
              Bridge is a free community that connects people whose work was changed by automation with people who already
              made the move: counselling, training, mentoring, jobs and internships, checked by facilitators.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <HeroStat label="Open services and opportunities" value={s?.publishedServices} />
            <HeroStat label="Opportunity providers" value={s?.providers} />
            <HeroStat label="Job seekers and learners" value={s?.seekers} />
            <HeroStat label="People placed or helped" value={s?.verifiedOutcomes} />
          </div>
        </div>
        <div className="mt-8">
          <WhoAreYou />
        </div>
        <p className="mt-4 text-xs text-white/70">
          {me ? (
            <>Signed in as {me.name ?? me.email}. <Link to={homeFor(me)} className="font-semibold text-white underline-offset-2 hover:underline">Open my page →</Link></>
          ) : (
            <>New here? <Link to="/about" className="font-semibold text-white underline-offset-2 hover:underline">What is Bridge</Link> · <Link to="/login" className="font-semibold text-white underline-offset-2 hover:underline">Register or sign in</Link></>
          )}
        </p>
      </section>

      <SectionHeading>How it works</SectionHeading>
      <div className="grid gap-3 md:grid-cols-3">
        {STEPS.map((st, i) => (
          <div key={st.title} className="card animate-in" style={stagger(i, 70)}>
            <span className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-700"><Icon d={st.icon} className="h-5 w-5" /></span>
            <p className="font-semibold text-ink">{i + 1}. {st.title}</p>
            <p className="mt-1 text-sm text-muted">{st.body}</p>
          </div>
        ))}
      </div>

      {openNow.length > 0 && (
        <>
          <SectionHeading aside={<span className="flex gap-3 text-sm"><Link to="/services" className="page-link">All services →</Link><Link to="/opportunities" className="page-link">All opportunities →</Link></span>}>Open now</SectionHeading>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {openNow.map((sv, i) => <ServiceCard key={sv.id} service={sv} skillNames={skillNames} index={i} />)}
          </div>
        </>
      )}
    </article>
  );
}
