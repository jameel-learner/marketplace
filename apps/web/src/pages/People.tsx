/**
 * People directory (A21): every real account a facilitator serves, newest first, with what they have done and what
 * waits for a facilitator. Personal details are visible to facilitators only.
 * @feature A21 A7
 */
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { GOAL_TYPE_LABELS, ROLE_LABELS, stateLabel, type Person } from '@bridge/shared';
import { api, useIndustries } from '../api';
import { Empty, ErrorNote, Loading } from '../components/ui';

const FILTERS = {
  all: { label: 'Everyone', test: () => true },
  waiting: { label: 'Waiting on you', test: (p: Person) => p.waiting > 0 },
  donors: { label: ROLE_LABELS.provider + 's', test: (p: Person) => p.roles.includes('provider') || Object.keys(p.offers).length > 0 },
  recipients: { label: ROLE_LABELS.seeker + 's', test: (p: Person) => p.roles.includes('seeker') || p.needs.length > 0 || Object.keys(p.applications).length > 0 },
  new: { label: 'Not onboarded', test: (p: Person) => !p.onboarded },
  hidden: { label: 'In a hidden chapter', test: (p: Person) => p.chapters.some((c) => c.hidden) },
} satisfies Record<string, { label: string; test: (p: Person) => boolean }>;
type Filter = keyof typeof FILTERS;

const summary = (m: Record<string, number>) =>
  Object.entries(m)
    .map(([k, n]) => `${n} ${stateLabel(k).toLowerCase()}`)
    .join(', ');

export function PeopleTab({ openOffers, openRecipient, openEnrollments }: { openOffers: () => void; openRecipient: (id: string) => void; openEnrollments: () => void }) {
  const q = useQuery({ queryKey: ['admin', 'people'], queryFn: () => api.adminPeople() });
  const { data: industries } = useIndustries();
  const [filter, setFilter] = useState<Filter>('all');
  const [text, setText] = useState('');
  const industryName = (id: string | null) => (id ? industries?.find((i) => i.id === id)?.name ?? id : 'No industry yet');

  const list = useMemo(() => {
    const t = text.trim().toLowerCase();
    return (q.data?.people ?? []).filter((p) => FILTERS[filter].test(p) && (!t || `${p.name ?? ''} ${p.email}`.toLowerCase().includes(t)));
  }, [q.data, filter, text]);

  if (q.isLoading) return <Loading />;
  const people = q.data?.people ?? [];
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {(Object.keys(FILTERS) as Filter[]).map((f) => {
          const n = people.filter(FILTERS[f].test).length;
          return (
            <button key={f} type="button" onClick={() => setFilter(f)} className={`rounded-full border px-3 py-1 text-sm ${filter === f ? 'border-brand-700 bg-brand-50 text-brand-700' : 'border-line text-muted hover:text-ink'}`}>
              {FILTERS[f].label} <span className="text-subtle">{n}</span>
            </button>
          );
        })}
        <input className="input ml-auto w-full sm:w-64" value={text} onChange={(e) => setText(e.target.value)} placeholder="Search name or email" aria-label="Search people" />
      </div>
      <ErrorNote error={q.error} />
      {list.length === 0 ? (
        <Empty>{people.length === 0 ? 'Nobody has signed up yet.' : 'Nobody matches this filter.'}</Empty>
      ) : (
        <div className="card divide-y divide-line p-0">
          {list.map((p) => {
            const isRecipient = FILTERS.recipients.test(p);
            const hasOffers = Object.keys(p.offers).length > 0;
            return (
              <div key={p.id} className="space-y-2 px-5 py-4">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span className="font-medium">{p.name ?? 'No name yet'}</span>
                  <span className="text-sm text-muted">{p.email}</span>
                  <span className="text-sm text-subtle">· {p.roles.map((r) => ROLE_LABELS[r]).join(' and ') || 'No role yet'} · {industryName(p.industryId)} · joined {p.joinedAt.slice(0, 10)}</span>
                  {p.waiting > 0 && <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700">{p.waiting} waiting on you</span>}
                </div>
                <ul className="space-y-0.5 text-sm text-muted">
                  {!p.onboarded && <li>Has not finished signing up (no profile yet).</li>}
                  {hasOffers ? <li>Offerings: {summary(p.offers)}</li> : p.roles.includes('provider') && <li>No offering yet.</li>}
                  {p.needs.length > 0 ? <li>Needs: {p.needs.map((g) => GOAL_TYPE_LABELS[g as keyof typeof GOAL_TYPE_LABELS] ?? g).join(', ')}</li> : isRecipient && <li>No needs shared yet.</li>}
                  {Object.keys(p.applications).length > 0 && <li>Applications: {summary(p.applications)}</li>}
                  {p.chapters.length > 0 && (
                    <li>
                      Chapters: {p.chapters.map((c) => (c.hidden ? `${c.name} (sample, hidden: invite them to a real chapter)` : c.name)).join(', ')}
                    </li>
                  )}
                </ul>
                <div className="flex flex-wrap gap-2">
                  {hasOffers && <button type="button" className="btn-subtle btn-sm" onClick={openOffers}>Review offerings</button>}
                  {isRecipient && <button type="button" className="btn-subtle btn-sm" onClick={() => openRecipient(p.id)}>Needs and matches</button>}
                  {Object.keys(p.applications).length > 0 && <button type="button" className="btn-subtle btn-sm" onClick={openEnrollments}>Applications</button>}
                  <a className="btn-subtle btn-sm" href={`mailto:${p.email}`}>Email</a>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
