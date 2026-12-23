/**
 * Chapters directory (/chapters): my chapters, every active chapter grouped by industry
 * and nested under its parent, "Propose a chapter", and the facilitator review queue.
 * @feature CH1 CH2 CH4 FL6
 */
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ApiError, type ChapterProposalInput, type ChapterSummary } from '@bridge/shared';
import { api, useIndustries, useMe, useTaxonomy } from '../../api';
import { Empty, ErrorNote, ICONS, Icon, Loading, PageHeader, Panel, SectionHeading, StatusBadge } from '../../components/ui';
import { ChapterActions, ChapterCard, PrinciplesDialog, useIndustryName, useInvalidateChapters } from './common';

export function ChaptersPage() {
  const { data: me } = useMe();
  const all = useQuery({ queryKey: ['chapters', 'all'], queryFn: () => api.chapters().then((r) => r.chapters) });
  const mine = useQuery({ queryKey: ['chapters', 'mine'], queryFn: () => api.myChapters().then((r) => r.chapters), enabled: !!me });
  const isAdmin = !!me && (me.roles.includes('admin') || me.roles.includes('super_admin'));
  const [proposing, setProposing] = useState(false);
  const industryName = useIndustryName();

  const groups = useMemo(() => {
    const list = all.data ?? [];
    const byId = new Map(list.map((c) => [c.id, c]));
    const out = new Map<string, ChapterSummary[]>();
    // Parents first, then their children, so the nesting reads top-down.
    const ordered = [...list].sort((a, b) => Number(!!a.parentId) - Number(!!b.parentId) || a.name.localeCompare(b.name));
    for (const c of ordered) {
      const key = c.industryId ?? '';
      out.set(key, [...(out.get(key) ?? []), c]);
    }
    return { byId, entries: [...out.entries()].sort(([a], [b]) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b))) };
  }, [all.data]);

  return (
    <div className="space-y-2">
      <PageHeader
        crumbs={[{ label: 'Chapters' }]}
        title="Chapters"
        byline="Not everybody can help everybody. Join the chapter for your domain: its lead and members know your field, and look out for you."
        actions={me ? <button className="btn-primary" onClick={() => setProposing((v) => !v)}>{proposing ? 'Close' : '+ Propose a chapter'}</button> : <Link className="btn-primary" to="/login">Sign in to join</Link>}
      />

      {proposing && me && <ProposeChapter onDone={() => setProposing(false)} />}
      {isAdmin && <ReviewQueue />}

      {me && (
        <>
          <SectionHeading aside={<span className="text-sm text-subtle">{mine.data?.length ?? 0} joined</span>}>My chapters</SectionHeading>
          {mine.isLoading ? <Loading variant="cards" count={2} /> : mine.data?.length ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {mine.data.map((c, i) => <ChapterCard key={c.id} chapter={c} index={i} parentName={c.parentId ? groups.byId.get(c.parentId)?.name : null} />)}
            </div>
          ) : (
            <Empty>{all.data?.length ? 'You have not joined a chapter yet. Pick the one for your domain below.' : 'You have not joined a chapter yet.'}</Empty>
          )}
        </>
      )}

      {all.isLoading && <Loading variant="cards" count={6} />}
      <ErrorNote error={all.error} />
      {!all.isLoading && !all.error && all.data?.length === 0 && (
        <Empty>No chapters yet. Be the first: {me ? 'propose one for your field' : 'sign in and propose one for your field'}, and a facilitator will review it. Open Help to see how chapters work with examples.</Empty>
      )}
      {groups.entries.map(([industryId, list]) => (
        <section key={industryId || 'cross'}>
          <SectionHeading aside={<span className="text-sm text-subtle">{list.length} chapters</span>}>
            {industryName(industryId || null)}
          </SectionHeading>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((c, i) => <ChapterCard key={c.id} chapter={c} index={i} parentName={c.parentId ? groups.byId.get(c.parentId)?.name : null} />)}
          </div>
        </section>
      ))}
    </div>
  );
}

/** CH4: propose a chapter. The proposer accepts the principles and becomes the lead on approval. */
function ProposeChapter({ onDone }: { onDone: () => void }) {
  const industries = useIndustries();
  const parents = useQuery({ queryKey: ['chapters', 'all'], queryFn: () => api.chapters().then((r) => r.chapters) });
  const navigate = useNavigate();
  const refresh = useInvalidateChapters();
  const [form, setForm] = useState<Omit<ChapterProposalInput, 'acceptPrinciplesVersion'>>({
    name: '', description: '', industryId: 'it', parentId: null, domainIds: [], reason: '',
  });
  const taxonomy = useTaxonomy(form.industryId ?? null);
  const [asking, setAsking] = useState(false);
  const propose = useMutation({
    mutationFn: (version: number) => api.proposeChapter({ ...form, acceptPrinciplesVersion: version }),
    onSuccess: (r) => {
      refresh();
      onDone();
      navigate(`/chapters/${r.chapter.slug}`);
    },
    onError: (e) => {
      if (!(e instanceof ApiError) || e.code !== 'principles_required') setAsking(false);
    },
  });
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));
  const parentOptions = (parents.data ?? []).filter((c) => !c.parentId && (form.industryId === null ? c.industryId === null : c.industryId === form.industryId));

  return (
    <form
      className="card animate-in mb-6 space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        setAsking(true);
      }}
    >
      <div>
        <h2 className="text-lg font-semibold text-ink">Propose a chapter</h2>
        <p className="text-sm text-subtle">A facilitator will talk to you before approving it. If it is approved, you lead it: you look after its members, connect them to help and keep it active.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="ch-name">Chapter name</label>
          <input id="ch-name" className="input" required minLength={3} maxLength={60} placeholder="e.g. Radiology & Imaging" value={form.name} onChange={(e) => set('name', e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="ch-industry">Industry</label>
          <select id="ch-industry" className="input" value={form.industryId ?? ''} onChange={(e) => setForm((f) => ({ ...f, industryId: e.target.value || null, parentId: null, domainIds: [] }))}>
            <option value="">Across industries</option>
            {industries.data?.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="ch-desc">Who it is for</label>
          <textarea id="ch-desc" className="input min-h-20" required minLength={10} maxLength={600} placeholder="Which people, which roles, what situation" value={form.description} onChange={(e) => set('description', e.target.value)} />
        </div>
        {parentOptions.length > 0 && (
          <div>
            <label className="label" htmlFor="ch-parent">Inside another chapter (optional)</label>
            <select id="ch-parent" className="input" value={form.parentId ?? ''} onChange={(e) => set('parentId', e.target.value || null)}>
              <option value="">No, a top-level chapter</option>
              {parentOptions.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
        )}
        {form.industryId && (taxonomy.data?.domains.length ?? 0) > 0 && (
          <fieldset>
            <legend className="label">Domains it covers (people in these domains are offered this chapter)</legend>
            <div className="flex flex-wrap gap-1.5">
              {taxonomy.data!.domains.map((d) => {
                const on = (form.domainIds ?? []).includes(d.id);
                return (
                  <button type="button" key={d.id} aria-pressed={on} onClick={() => set('domainIds', on ? (form.domainIds ?? []).filter((x) => x !== d.id) : [...(form.domainIds ?? []), d.id])}
                    className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${on ? 'border-brand-700 bg-brand-50 text-brand-800' : 'border-line text-muted hover:border-brand-600'}`}>
                    {d.name}
                  </button>
                );
              })}
            </div>
          </fieldset>
        )}
        <div className="sm:col-span-2">
          <label className="label" htmlFor="ch-reason">Why you will lead it</label>
          <textarea id="ch-reason" className="input min-h-20" required minLength={10} maxLength={1000} placeholder="Your experience in this field, and how you will help members" value={form.reason} onChange={(e) => set('reason', e.target.value)} />
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" className="btn-subtle" onClick={onDone}>Cancel</button>
        <button className="btn-primary" disabled={propose.isPending}>Continue</button>
      </div>
      {!asking && <ErrorNote error={propose.error} />}
      {asking && (
        <PrinciplesDialog action="Accept and send proposal" busy={propose.isPending} error={propose.error} onClose={() => setAsking(false)} onAccept={(v) => propose.mutate(v)} />
      )}
    </form>
  );
}

/** FL6 queue for facilitators: proposals in their industries (cross-industry ones need an all-industry grant). */
function ReviewQueue() {
  const q = useQuery({ queryKey: ['chapters', 'review'], queryFn: () => api.reviewChapters('proposed').then((r) => r.chapters) });
  const industryName = useIndustryName();
  if (q.isLoading) return <Loading />;
  if (!q.data?.length) return null;
  return (
    <section className="mb-4">
      <SectionHeading aside={<span className="lozenge lz-new">{q.data.length} waiting</span>}>Proposals to review</SectionHeading>
      <Panel tone="note">Talk to the proposer before approving: approval makes them the chapter lead, and they must have accepted the chapter principles.</Panel>
      <div className="mt-3 space-y-3">
        {q.data.map((c) => (
          <div key={c.id} className="card space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Link to={`/chapters/${c.slug}`} className="font-semibold text-ink hover:text-brand-700">{c.name}</Link>
              <StatusBadge status={c.status} />
              <span className="text-xs text-subtle">{industryName(c.industryId)}</span>
            </div>
            <p className="text-sm text-muted">{c.description}</p>
            {c.proposal && (
              <p className="flex items-start gap-2 text-sm text-ink"><Icon d={ICONS.user} className="mt-0.5 h-4 w-4 shrink-0 text-subtle" /><span><strong>{c.proposal.by}:</strong> {c.proposal.note}</span></p>
            )}
            <ChapterActions chapter={c} />
          </div>
        ))}
      </div>
    </section>
  );
}
