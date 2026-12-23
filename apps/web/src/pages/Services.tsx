/**
 * S5 browse and search. Filters live in the URL so links and search work.
 * U7/S18: "Services" lists offerings (counselling, training, workshops, programmes, mentoring); "Careers and
 * Opportunities" lists verified listings (jobs and internships, freelance work, franchises).
 * @feature S5 S18 U4 U7 CH10
 */
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import { LISTING_TYPES, MODES, OFFERING_TYPES, SERVICE_TYPE_LABELS, TRACKS, stateLabel } from '@bridge/shared';
import { api, useIndustries, useMe, useSkillNames, useTaxonomy } from '../api';
import { Empty, ErrorNote, Loading, PageHeader, ServiceCard } from '../components/ui';
import { CatalogueChapterFilter } from '../modules/chapters/ServiceChapters';

const FAMILY = {
  offering: {
    title: 'Services',
    path: '/services',
    types: OFFERING_TYPES,
    byline: 'Counselling, training, workshops, programmes and mentoring, given by opportunity providers and curated by facilitators.',
    empty: 'No services match these filters yet. Facilitators use these gaps to recruit new opportunity providers.',
  },
  listing: {
    title: 'Careers and Opportunities',
    path: '/opportunities',
    types: LISTING_TYPES,
    byline: 'Jobs and internships, freelance work and franchises. A facilitator checks every listing before it is published.',
    empty: 'No open opportunities match these filters yet. New listings appear here once a facilitator has checked them.',
  },
} as const;

export function OpportunitiesPage() {
  return <ServicesPage family="listing" />;
}

export function ServicesPage({ family = 'offering' }: { family?: keyof typeof FAMILY }) {
  const page = FAMILY[family];
  const { data: me } = useMe();
  const industries = useIndustries();
  const [params, setParams] = useSearchParams();
  const industry = params.get('industry') ?? me?.profile.industryId ?? 'it';
  const type = params.get('type') ?? '';
  const mode = params.get('mode') ?? '';
  const skill = params.get('skill') ?? '';
  const q = params.get('q') ?? '';
  const track = params.get('track') ?? '';
  const chapter = params.get('chapter') ?? '';
  const trackInfo = TRACKS.find((t) => t.id === track);
  const set = (key: string, value: string) =>
    setParams((p) => {
      const next = new URLSearchParams(p);
      if (value) next.set(key, value);
      else next.delete(key);
      if (key === 'industry') (next.delete('skill'), next.delete('chapter'));
      return next;
    }, { replace: true });

  const taxonomy = useTaxonomy(industry);
  const skillNames = useSkillNames(industry);
  const filters = { industry, type, mode, skill, q, track, chapter, family };
  const services = useQuery({ queryKey: ['services', filters], queryFn: () => api.services(filters) });
  const industryName = industries.data?.find((i) => i.id === industry)?.name ?? industry;

  return (
    <div>
      <PageHeader
        crumbs={[{ label: page.title, to: page.path }, ...(trackInfo ? [{ label: trackInfo.label }] : []), ...(type ? [{ label: SERVICE_TYPE_LABELS[type as keyof typeof SERVICE_TYPE_LABELS] ?? type }] : [])]}
        title={trackInfo ? `${page.title}: ${trackInfo.label}` : type ? SERVICE_TYPE_LABELS[type as keyof typeof SERVICE_TYPE_LABELS] : page.title}
        byline={`${page.byline} ${services.data?.services.length ?? '…'} open in ${industryName}.`}
      />
      <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="Tracks">
        {[{ id: '', label: 'All tracks' }, ...TRACKS].map((t) => (
          <button key={t.id} onClick={() => set('track', t.id)} className={`rounded-full border px-3 py-1 text-xs font-semibold transition-all ${track === t.id ? 'border-brand-700 bg-primary text-on-primary shadow-sm' : 'border-line bg-card text-muted hover:border-brand-600 hover:text-ink'}`}>
            {t.label}
          </button>
        ))}
      </div>
      <div className="mb-5 flex flex-wrap gap-2">
        <select className="input w-auto" value={industry} onChange={(e) => set('industry', e.target.value)} aria-label="Industry">
          {industries.data?.map((i) => <option key={i.id} value={i.id}>{i.name}{i.status === 'pilot' ? ' (pilot)' : ''}</option>)}
        </select>
        <select className="input w-auto" value={type} onChange={(e) => set('type', e.target.value)} aria-label="Type">
          <option value="">All types</option>
          {page.types.map((t) => <option key={t} value={t}>{SERVICE_TYPE_LABELS[t]}</option>)}
        </select>
        <select className="input w-auto" value={mode} onChange={(e) => set('mode', e.target.value)} aria-label="Mode">
          <option value="">Any mode</option>
          {MODES.map((m) => <option key={m} value={m}>{stateLabel(m)}</option>)}
        </select>
        <select className="input w-auto" value={skill} onChange={(e) => set('skill', e.target.value)} aria-label="Skill">
          <option value="">Any skill</option>
          {taxonomy.data?.skills.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <CatalogueChapterFilter industryId={industry} value={chapter} onChange={(v) => set('chapter', v)} />
        <input className="input w-56" placeholder="Filter by title" value={q} onChange={(e) => set('q', e.target.value)} />
      </div>
      <ErrorNote error={services.error} />
      {services.isLoading ? (
        <Loading variant="cards" count={6} />
      ) : services.data?.services.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {services.data.services.map((s, i) => <ServiceCard key={s.id} service={s} skillNames={skillNames} index={i} />)}
        </div>
      ) : (
        <Empty>{page.empty}</Empty>
      )}
    </div>
  );
}
