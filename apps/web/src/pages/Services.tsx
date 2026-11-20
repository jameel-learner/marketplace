/** S5 browse and search. Filters live in the URL so sidebar links and search work. */
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import { MODES, SERVICE_TYPE_LABELS, SERVICE_TYPES, stateLabel } from '@bridge/shared';
import { api, useIndustries, useMe, useSkillNames, useTaxonomy } from '../api';
import { Empty, ErrorNote, Loading, PageHeader, ServiceCard } from '../components/ui';

export function ServicesPage() {
  const { data: me } = useMe();
  const industries = useIndustries();
  const [params, setParams] = useSearchParams();
  const industry = params.get('industry') ?? me?.profile.industryId ?? 'it';
  const type = params.get('type') ?? '';
  const mode = params.get('mode') ?? '';
  const skill = params.get('skill') ?? '';
  const q = params.get('q') ?? '';
  const set = (key: string, value: string) =>
    setParams((p) => {
      const next = new URLSearchParams(p);
      if (value) next.set(key, value);
      else next.delete(key);
      if (key === 'industry') next.delete('skill');
      return next;
    }, { replace: true });

  const taxonomy = useTaxonomy(industry);
  const skillNames = useSkillNames(industry);
  const filters = { industry, type, mode, skill, q };
  const services = useQuery({ queryKey: ['services', filters], queryFn: () => api.services(filters) });
  const industryName = industries.data?.find((i) => i.id === industry)?.name ?? industry;

  return (
    <div>
      <PageHeader
        crumbs={[{ label: 'Services', to: '/services' }, ...(type ? [{ label: SERVICE_TYPE_LABELS[type as keyof typeof SERVICE_TYPE_LABELS] ?? type }] : [])]}
        title={type ? SERVICE_TYPE_LABELS[type as keyof typeof SERVICE_TYPE_LABELS] : 'Services'}
        byline={`${services.data?.services.length ?? '…'} published in ${industryName} · curated by coordinators, delivered by practitioners who adapted`}
      />
      <div className="mb-5 flex flex-wrap gap-2">
        <select className="input w-auto" value={industry} onChange={(e) => set('industry', e.target.value)} aria-label="Industry">
          {industries.data?.map((i) => <option key={i.id} value={i.id}>{i.name}{i.status === 'pilot' ? ' (pilot)' : ''}</option>)}
        </select>
        <select className="input w-auto" value={type} onChange={(e) => set('type', e.target.value)} aria-label="Type">
          <option value="">All types</option>
          {SERVICE_TYPES.map((t) => <option key={t} value={t}>{SERVICE_TYPE_LABELS[t]}</option>)}
        </select>
        <select className="input w-auto" value={mode} onChange={(e) => set('mode', e.target.value)} aria-label="Mode">
          <option value="">Any mode</option>
          {MODES.map((m) => <option key={m} value={m}>{stateLabel(m)}</option>)}
        </select>
        <select className="input w-auto" value={skill} onChange={(e) => set('skill', e.target.value)} aria-label="Skill">
          <option value="">Any skill</option>
          {taxonomy.data?.skills.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <input className="input w-56" placeholder="Filter by title" value={q} onChange={(e) => set('q', e.target.value)} />
      </div>
      <ErrorNote error={services.error} />
      {services.isLoading ? (
        <Loading />
      ) : services.data?.services.length ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {services.data.services.map((s) => <ServiceCard key={s.id} service={s} skillNames={skillNames} />)}
        </div>
      ) : (
        <Empty>No services match these filters yet. Coordinators use these gaps to recruit new providers.</Empty>
      )}
    </div>
  );
}
