/** Provider workspace: submit offers (P3), co-design thread (P4), approve services (P5). */
import { useState } from 'react';
import { Link } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  MODES,
  OFFER_FLOW,
  SERVICE_FLOW,
  SERVICE_TYPE_LABELS,
  SERVICE_TYPES,
  nextStates,
  stateLabel,
  type Offer,
  type OfferInput,
} from '@bridge/shared';
import { api, useMe, useSkillNames, useTaxonomy } from '../api';
import { Empty, ErrorNote, Loading, PageHeader, StatusBadge } from '../components/ui';

export function ProviderPage() {
  const { data: me, isLoading } = useMe();
  const offers = useQuery({ queryKey: ['my-offers'], queryFn: api.myOffers, enabled: !!me?.roles.includes('provider') });
  const [showForm, setShowForm] = useState(false);
  const [openThread, setOpenThread] = useState<string | null>(null);
  const qc = useQueryClient();
  const skillNames = useSkillNames(me?.profile.industryId);
  const submit = useMutation({
    mutationFn: (id: string) => api.transition('offer', id, 'submitted'),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['my-offers'] }),
  });

  if (isLoading) return <Loading />;
  if (!me) return <p>Please <Link className="text-brand-700" to="/login">sign in</Link>.</p>;
  if (!me.roles.includes('provider')) return <Empty>Your account does not have the provider role.</Empty>;

  return (
    <div className="space-y-8">
      <PageHeader
        crumbs={[{ label: 'Provide' }]}
        title="Provide"
        byline="Describe what you can give. A coordinator shapes it into a service with you."
        actions={<button className="btn-primary" onClick={() => setShowForm((v) => !v)}>{showForm ? 'Close' : '+ New offer'}</button>}
      />

      {showForm && <OfferForm industryId={me.profile.industryId} onDone={() => setShowForm(false)} />}

      <ServicesToApprove />

      <section className="space-y-3">
        <h2 className="text-xl font-semibold border-b border-line pb-2">My offers</h2>
        <ErrorNote error={submit.error} />
        {offers.isLoading ? (
          <Loading />
        ) : offers.data?.offers.length ? (
          <div className="space-y-3">
            {offers.data.offers.map((o) => (
              <div key={o.id} className="card space-y-3">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold uppercase text-brand-700">{SERVICE_TYPE_LABELS[o.serviceType]}</p>
                    <p className="font-semibold">{o.title}</p>
                  </div>
                  <StatusBadge status={o.status} />
                  {nextStates(OFFER_FLOW, o.status, 'provider').includes('submitted') && (
                    <button className="btn-primary btn-sm" disabled={submit.isPending} onClick={() => submit.mutate(o.id)}>Submit for review</button>
                  )}
                  <button className="btn-secondary btn-sm" onClick={() => setOpenThread(openThread === o.id ? null : o.id)}>Co-design thread</button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {o.skillIds.map((id) => <span key={id} className="chip">{skillNames[id] ?? id}</span>)}
                </div>
                {openThread === o.id && <Thread offer={o} />}
              </div>
            ))}
          </div>
        ) : (
          <Empty>No offers yet. Start with what helped you survive the change.</Empty>
        )}
      </section>
    </div>
  );
}

function OfferForm({ industryId, onDone }: { industryId: string | null; onDone: () => void }) {
  const qc = useQueryClient();
  const taxonomy = useTaxonomy(industryId);
  const [form, setForm] = useState<OfferInput>({ serviceType: 'training', title: '', description: '', skillIds: [], mode: 'online', capacity: 20, availability: '' });
  const save = useMutation({
    mutationFn: () => api.createOffer(form),
    onSuccess: () => (qc.invalidateQueries({ queryKey: ['my-offers'] }), onDone()),
  });
  const set = <K extends keyof OfferInput>(k: K, v: OfferInput[K]) => setForm((f) => ({ ...f, [k]: v }));
  return (
    <form className="card space-y-4" onSubmit={(e) => (e.preventDefault(), save.mutate())}>
      <div className="grid gap-4 md:grid-cols-3">
        <div>
          <label className="label">Type</label>
          <select className="input" value={form.serviceType} onChange={(e) => set('serviceType', e.target.value as OfferInput['serviceType'])}>
            {SERVICE_TYPES.map((t) => <option key={t} value={t}>{SERVICE_TYPE_LABELS[t]}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Mode</label>
          <select className="input" value={form.mode} onChange={(e) => set('mode', e.target.value as OfferInput['mode'])}>
            {MODES.map((m) => <option key={m} value={m}>{stateLabel(m)}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Capacity (people)</label>
          <input type="number" min={1} className="input" value={form.capacity ?? ''} onChange={(e) => set('capacity', e.target.value ? Number(e.target.value) : null)} />
        </div>
      </div>
      <div>
        <label className="label">Title</label>
        <input className="input" required minLength={5} value={form.title} onChange={(e) => set('title', e.target.value)} placeholder="e.g. Playwright for manual testers" />
      </div>
      <div>
        <label className="label">What you will offer (syllabus, JD, scope or budget)</label>
        <textarea className="input min-h-28" required minLength={20} value={form.description} onChange={(e) => set('description', e.target.value)} />
      </div>
      <div>
        <label className="label">Availability</label>
        <input className="input" value={form.availability ?? ''} onChange={(e) => set('availability', e.target.value)} placeholder="e.g. Saturdays 10-1" />
      </div>
      <div>
        <span className="label">Skills</span>
        <div className="flex max-h-36 flex-wrap gap-2 overflow-y-auto rounded-[3px] border border-line p-3">
          {taxonomy.data?.skills.map((s) => {
            const on = form.skillIds?.includes(s.id);
            return (
              <button type="button" key={s.id} onClick={() => set('skillIds', on ? form.skillIds!.filter((x) => x !== s.id) : [...(form.skillIds ?? []), s.id])} className={`rounded-full px-2.5 py-1 text-xs font-medium ${on ? 'bg-brand-700 text-white' : 'bg-slate-100 text-slate-700'}`}>
                {s.name}
              </button>
            );
          })}
        </div>
      </div>
      <button className="btn-primary" disabled={save.isPending}>Save draft</button>
      <ErrorNote error={save.error} />
    </form>
  );
}

export function Thread({ offer }: { offer: Offer }) {
  const qc = useQueryClient();
  const key = ['offer-comments', offer.id];
  const comments = useQuery({ queryKey: key, queryFn: () => api.offerComments(offer.id) });
  const [text, setText] = useState('');
  const post = useMutation({
    mutationFn: () => api.addOfferComment(offer.id, text),
    onSuccess: () => (setText(''), qc.invalidateQueries({ queryKey: key })),
  });
  return (
    <div className="space-y-3 rounded-[3px] bg-surface p-4">
      <p className="whitespace-pre-line text-sm text-muted">{offer.description}</p>
      {comments.data?.comments.map((c) => (
        <div key={c.id} className="rounded-[3px] bg-white p-3 text-sm">
          <p className="font-semibold">{c.authorName ?? 'Someone'}</p>
          <p>{c.body}</p>
        </div>
      ))}
      <form className="flex gap-2" onSubmit={(e) => (e.preventDefault(), text.trim() && post.mutate())}>
        <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Write a message" />
        <button className="btn-primary btn-sm" disabled={post.isPending}>Send</button>
      </form>
      <ErrorNote error={post.error ?? comments.error} />
    </div>
  );
}

/** P5 approve services built from my offers; P8 see the services I deliver. */
function ServicesToApprove() {
  const qc = useQueryClient();
  const mine = useQuery({ queryKey: ['my-services'], queryFn: api.myServices });
  const move = useMutation({
    mutationFn: ({ id, to }: { id: string; to: string }) => api.transition('service', id, to),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['my-services'] }),
  });
  const services = mine.data?.services ?? [];
  if (services.length === 0) return null;
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-semibold border-b border-line pb-2">Services I deliver</h2>
      <ErrorNote error={move.error} />
      <div className="card divide-y divide-line p-0">
        {services.map((s) => (
          <div key={s.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
            <Link to={`/services/${s.id}`} className="min-w-0 flex-1 font-medium hover:text-brand-700">{s.title}</Link>
            <span className="text-xs text-muted">{s.seatsTaken} enrolled</span>
            <StatusBadge status={s.status} />
            {nextStates(SERVICE_FLOW, s.status, 'provider').map((to) => (
              <button key={to} className={to === 'approved' ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'} disabled={move.isPending} onClick={() => move.mutate({ id: s.id, to })}>
                {to === 'approved' ? 'Approve' : to === 'draft' ? 'Request changes' : stateLabel(to)}
              </button>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}
