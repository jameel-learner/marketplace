/**
 * Job-search playbook (CH12, ADR-027): the page (/chapters/:slug/playbook), its editor for the chapter
 * team, and the card on the chapter page. Steps keep their ids so help requests can link to them.
 * @feature CH12
 */
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PLAYBOOK_LIMITS, SERVICE_TYPE_LABELS, type ChapterPlaybook, type PlaybookInput } from '@bridge/shared';
import { api } from '../../api';
import { CostPill, ErrorNote, ICONS, Icon, Loading, PageHeader, Panel, TypeTile } from '../../components/ui';
import { timeAgo } from './forum';

export function usePlaybook(slug: string, enabled = true) {
  return useQuery({ queryKey: ['chapters', 'playbook', slug], queryFn: () => api.playbook(slug).then((r) => r.playbook), enabled, retry: false });
}

/** Chapter page: the first steps, with a link to the whole playbook. */
export function PlaybookCard({ slug }: { slug: string }) {
  const q = usePlaybook(slug);
  if (!q.data) return null;
  const p = q.data;
  return (
    <div className="card space-y-2">
      <h2 className="flex items-center gap-2 font-semibold text-ink"><Icon d={ICONS.route} className="h-4 w-4 text-brand-700" />Job-search playbook</h2>
      <ol className="space-y-1 text-sm">
        {p.steps.slice(0, 4).map((s, i) => (
          <li key={s.id} className="flex gap-2">
            <span className="w-4 shrink-0 text-right text-xs font-semibold text-subtle tabular-nums">{i + 1}</span>
            <Link to={`/chapters/${slug}/playbook#step-${s.id}`} className="text-ink hover:text-brand-700">{s.title}</Link>
          </li>
        ))}
      </ol>
      <Link to={`/chapters/${slug}/playbook`} className="text-sm font-semibold text-brand-700 hover:underline">
        {p.steps.length > 4 ? `All ${p.steps.length} steps` : 'Read the playbook'}{p.canEdit ? ' · edit' : ''}
      </Link>
    </div>
  );
}

export function PlaybookPage() {
  const { slug = '' } = useParams();
  const q = usePlaybook(slug);
  const [editing, setEditing] = useState(false);
  if (q.isLoading) return <Loading />;
  if (!q.data) return <div className="space-y-3"><ErrorNote error={q.error} /><Link className="text-brand-700" to={`/chapters/${slug}`}>Back to the chapter</Link></div>;
  const p = q.data;
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader
        crumbs={[{ label: 'Chapters', to: '/chapters' }, { label: p.chapter.name, to: `/chapters/${slug}` }, { label: 'Playbook' }]}
        title="Job-search playbook"
        byline={p.isDefault ? 'The Bridge default. The chapter team can adapt it to this domain.' : `Written by the ${p.chapter.name} team${p.updatedBy ? ` · last edited by ${p.updatedBy}` : ''}${p.updatedAt ? `, ${timeAgo(p.updatedAt)}` : ''}`}
        actions={p.canEdit && !editing ? <button className="btn-primary" onClick={() => setEditing(true)}>Edit playbook</button> : undefined}
      />
      {editing ? <PlaybookEditor playbook={p} slug={slug} onDone={() => setEditing(false)} /> : (
        <ol className="space-y-3">
          {p.steps.map((s, i) => (
            <li key={s.id} id={`step-${s.id}`} className="card scroll-mt-20 space-y-2 target:ring-2 target:ring-brand-600">
              <div className="flex items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-50 text-sm font-bold text-brand-800 tabular-nums">{i + 1}</span>
                <h2 className="text-[16px] font-semibold text-ink">{s.title}</h2>
              </div>
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted">{s.body}</p>
              {s.service && (
                <Link to={`/services/${s.service.id}`} className="flex items-center gap-3 rounded-lg border border-line bg-raised/50 p-3 hover:border-brand-600">
                  <TypeTile type={s.service.serviceType} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="overline block">{SERVICE_TYPE_LABELS[s.service.serviceType]}</span>
                    <span className="block truncate text-sm font-semibold text-ink">{s.service.title}</span>
                  </span>
                  <CostPill s={s.service} />
                </Link>
              )}
            </li>
          ))}
        </ol>
      )}
      <Panel tone="info">Stuck at a step? <Link className="font-semibold text-brand-700" to={`/chapters/${slug}`}>Post a help request</Link> in the chapter and its team will pick it up.</Panel>
    </div>
  );
}

type Draft = { id?: string; title: string; body: string; serviceId: string | null };

function PlaybookEditor({ playbook: p, slug, onDone }: { playbook: ChapterPlaybook; slug: string; onDone: () => void }) {
  const qc = useQueryClient();
  const [steps, setSteps] = useState<Draft[]>(p.steps.map(({ id, title, body, serviceId }) => ({ id, title, body, serviceId })));
  const services = useQuery({ queryKey: ['chapters', 'one-services', slug], queryFn: () => api.chapter(slug).then((r) => r.chapter.services) });
  const save = useMutation({
    mutationFn: (input: PlaybookInput) => api.savePlaybook(slug, input),
    onSuccess: ({ playbook }) => {
      qc.setQueryData(['chapters', 'playbook', slug], playbook);
      qc.invalidateQueries({ queryKey: ['chapters', 'post'] });
      onDone();
    },
  });
  const set = (i: number, patch: Partial<Draft>) => setSteps((all) => all.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const move = (i: number, d: -1 | 1) =>
    setSteps((all) => {
      const next = [...all];
      const [x] = next.splice(i, 1);
      next.splice(i + d, 0, x!);
      return next;
    });
  // Services offered: the chapter's own, plus any already chosen (so an edit never drops one silently).
  const options = [...(services.data ?? []), ...p.steps.flatMap((s) => (s.service ? [s.service] : []))].filter((s, i, all) => all.findIndex((x) => x.id === s.id) === i);

  return (
    <div className="space-y-3">
      {steps.map((s, i) => (
        <div key={s.id ?? `new-${i}`} className="card space-y-2">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-50 text-xs font-bold text-brand-800">{i + 1}</span>
            <input className="input flex-1" aria-label={`Step ${i + 1} title`} maxLength={PLAYBOOK_LIMITS.titleMax} value={s.title} onChange={(e) => set(i, { title: e.target.value })} />
            <button className="btn-subtle btn-sm" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up">↑</button>
            <button className="btn-subtle btn-sm" disabled={i === steps.length - 1} onClick={() => move(i, 1)} aria-label="Move down">↓</button>
            <button className="btn-subtle btn-sm" onClick={() => setSteps((all) => all.filter((_, j) => j !== i))}>Remove</button>
          </div>
          <textarea className="input min-h-24" aria-label={`Step ${i + 1} guidance`} maxLength={PLAYBOOK_LIMITS.bodyMax} value={s.body} onChange={(e) => set(i, { body: e.target.value })} />
          <select className="input" aria-label={`Step ${i + 1} service`} value={s.serviceId ?? ''} onChange={(e) => set(i, { serviceId: e.target.value || null })}>
            <option value="">No service for this step</option>
            {options.map((o) => <option key={o.id} value={o.id}>{SERVICE_TYPE_LABELS[o.serviceType]}: {o.title}</option>)}
          </select>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn-subtle" disabled={steps.length >= PLAYBOOK_LIMITS.maxSteps} onClick={() => setSteps((all) => [...all, { title: '', body: '', serviceId: null }])}>Add a step</button>
        <span className="text-xs text-subtle">Up to {PLAYBOOK_LIMITS.maxSteps} steps.</span>
      </div>
      <div className="flex flex-wrap gap-2">
        <button className="btn-primary" disabled={save.isPending} onClick={() => save.mutate({ steps })}>Save playbook</button>
        <button className="btn-subtle" onClick={onDone}>Cancel</button>
        {!p.isDefault && (
          <button className="btn-subtle ml-auto" disabled={save.isPending} onClick={() => save.mutate({ steps: [] })}>Go back to the Bridge default</button>
        )}
      </div>
      <ErrorNote error={save.error} />
    </div>
  );
}
