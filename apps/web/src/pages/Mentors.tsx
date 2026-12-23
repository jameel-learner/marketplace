/**
 * S19 mentor directory: people giving mentoring, counselling or mock interviews, grouped by domain. Shows only what
 * service pages already show publicly (name and services); people ask for mentoring through the service page.
 * @feature S19 U7
 */
import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { SERVICE_TYPE_LABELS, type Mentor } from '@bridge/shared';
import { api, useIndustries, useMe, useTaxonomy } from '../api';
import { Empty, ErrorNote, Loading, PageHeader, SectionHeading } from '../components/ui';

export function MentorsPage() {
  const { data: me } = useMe();
  const industries = useIndustries();
  const [params, setParams] = useSearchParams();
  const industry = params.get('industry') ?? me?.profile.industryId ?? 'it';
  const q = useQuery({ queryKey: ['mentors', industry], queryFn: () => api.mentors(industry) });
  const taxonomy = useTaxonomy(industry);

  // Each mentor appears under every domain their services' skills belong to; "Across domains" otherwise.
  const groups = useMemo(() => {
    const domainName = new Map((taxonomy.data?.domains ?? []).map((d) => [d.id, d.name]));
    const skillDomains = new Map((taxonomy.data?.skills ?? []).map((s) => [s.id, s.domainIds]));
    const out = new Map<string, Mentor[]>();
    for (const m of q.data?.mentors ?? []) {
      const ids = new Set(m.services.flatMap((s) => s.skillIds.flatMap((k) => skillDomains.get(k) ?? [])));
      const names = ids.size ? [...ids].map((id) => domainName.get(id) ?? id) : ['Across domains'];
      for (const n of names) out.set(n, [...(out.get(n) ?? []), m]);
    }
    return [...out.entries()].sort(([a], [b]) => (a === 'Across domains' ? 1 : b === 'Across domains' ? -1 : a.localeCompare(b)));
  }, [q.data, taxonomy.data]);

  return (
    <div className="space-y-2">
      <PageHeader
        crumbs={[{ label: 'Mentors' }]}
        title="Find a mentor"
        byline="People who have made the move help you make yours: mentoring, counselling and mock interviews, by domain. Open a mentor's service to ask for a place."
      />
      <div className="mb-3 flex flex-wrap gap-2">
        <select
          className="input w-auto"
          value={industry}
          onChange={(e) => setParams((p) => (p.set('industry', e.target.value), p), { replace: true })}
          aria-label="Industry"
        >
          {industries.data?.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
        </select>
      </div>
      <ErrorNote error={q.error} />
      {q.isLoading ? (
        <Loading variant="cards" count={3} />
      ) : groups.length === 0 ? (
        <Empty>
          No mentors are listed here yet. Want to mentor? <Link className="font-semibold text-brand-700" to={me ? '/donor' : '/login?as=donor'}>Offer a mentoring session</Link>: a facilitator
          will help you set it up.
        </Empty>
      ) : (
        groups.map(([domain, mentors]) => (
          <section key={domain}>
            <SectionHeading aside={<span className="text-sm text-subtle">{mentors.length} {mentors.length === 1 ? 'mentor' : 'mentors'}</span>}>{domain}</SectionHeading>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {mentors.map((m) => (
                <div key={m.userId} className="card space-y-2">
                  <p className="font-semibold text-ink">{m.name}</p>
                  <ul className="space-y-1 text-sm">
                    {m.services.map((s) => (
                      <li key={s.id}>
                        <Link className="text-brand-700 hover:underline" to={`/services/${s.id}`}>{s.title}</Link>
                        <span className="text-subtle"> · {SERVICE_TYPE_LABELS[s.serviceType]}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
