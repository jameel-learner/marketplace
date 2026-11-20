/** Coordinator console. @feature A1 A2 A3 A6 A7 A8 A9 A11 A14 A17 */
import { useState } from 'react';
import { Link } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  COST_MODELS,
  ENROLLMENT_FLOW,
  FLOWS,
  GOAL_TYPE_LABELS,
  LEVELS,
  MODES,
  OFFER_FLOW,
  OUTCOME_FLOW,
  SCHEDULES,
  SERVICE_FLOW,
  SERVICE_TYPE_LABELS,
  nextStates,
  stateLabel,
  type FlowId,
  type Offer,
  type ServiceInput,
} from '@bridge/shared';
import { api, useMe, useSkillNames } from '../api';
import { Empty, ErrorNote, ICONS, Loading, PageHeader, ScoreRing, StatTile, StatusBadge, toneOf } from '../components/ui';
import { Thread } from './Provider';

const TABS = ['Overview', 'Offer inbox', 'Services', 'Seekers', 'Enrollments', 'Outcomes'] as const;
type Tab = (typeof TABS)[number];

export function AdminPage() {
  const { data: me, isLoading } = useMe();
  const [tab, setTab] = useState<Tab>('Overview');
  if (isLoading) return <Loading />;
  const isAdmin = me?.roles.includes('admin') || me?.roles.includes('super_admin');
  if (!me || !isAdmin) return <Empty>The coordinator console is for Bridge admins.</Empty>;
  return (
    <div className="space-y-6">
      <PageHeader crumbs={[{ label: 'Coordinate' }]} title="Coordinator console" byline={`${me.name ?? me.email} · curate supply, align demand, verify outcomes`} />
      <div className="flex flex-wrap gap-1 border-b-2 border-line">
        {TABS.map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`-mb-0.5 border-b-2 px-2 py-2 text-sm font-medium ${tab === t ? 'border-brand-700 text-brand-700' : 'border-transparent text-muted hover:text-ink'}`}>
            {t}
          </button>
        ))}
      </div>
      {tab === 'Overview' && <Overview />}
      {tab === 'Offer inbox' && <OfferInbox industryId={me.profile.industryId ?? 'it'} />}
      {tab === 'Services' && <ServicesTab />}
      {tab === 'Seekers' && <SeekersTab />}
      {tab === 'Enrollments' && <EnrollmentsTab />}
      {tab === 'Outcomes' && <OutcomesTab />}
    </div>
  );
}

/** Buttons for every move the admin may make, straight from flows.ts. */
function FlowButtons({ flow, id, status, onDone }: { flow: FlowId; id: string; status: string; onDone: () => void }) {
  const move = useMutation({ mutationFn: (to: string) => api.transition(flow, id, to), onSuccess: onDone });
  const options = nextStates(FLOWS[flow], status, 'admin');
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {options.map((to) => (
        <button key={to} className={['declined', 'rejected', 'dropped', 'archived'].includes(to) ? 'btn-secondary btn-sm' : 'btn-primary btn-sm'} disabled={move.isPending} onClick={() => move.mutate(to)}>
          {stateLabel(to)}
        </button>
      ))}
      {move.error && <ErrorNote error={move.error} />}
    </span>
  );
}

function Overview() {
  const r = useQuery({ queryKey: ['admin', 'report'], queryFn: api.adminReport });
  if (r.isLoading) return <Loading variant="cards" count={6} />;
  const d = r.data;
  const tiles: { label: string; value: number | undefined; icon: string; hue: string; caption: string }[] = [
    { label: 'Providers', value: d?.providers, icon: ICONS.users, hue: 'var(--t-1)', caption: 'Practitioners giving back' },
    { label: 'Seekers', value: d?.seekers, icon: ICONS.heart, hue: 'var(--t-7)', caption: 'People being helped' },
    { label: 'Published services', value: d?.publishedServices, icon: ICONS.layers, hue: 'var(--t-3)', caption: 'Live in the catalogue' },
    { label: 'Enrollments', value: d?.enrollments, icon: ICONS.route, hue: 'var(--t-2)', caption: 'Across all services' },
    { label: 'Verified outcomes', value: d?.verifiedOutcomes, icon: ICONS.check, hue: 'var(--t-6)', caption: 'Hires, gigs, certificates' },
    { label: 'Offers awaiting review', value: d?.offersAwaitingReview, icon: ICONS.inbox, hue: 'var(--t-8)', caption: 'Your queue right now' },
  ];
  return (
    <div className="space-y-8">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {tiles.map((t, i) => <StatTile key={t.label} index={i} {...t} />)}
      </div>
      {d && (
        <section className="card space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-ink">Workflow pipelines</h2>
              <p className="text-sm text-subtle">Live count of items in every state of each audited workflow (FL1–FL4). States and order come from the same flow definitions the API enforces.</p>
            </div>
          </div>
          {(['offer', 'service', 'enrollment', 'outcome'] as const).map((flow) => (
            <Pipeline key={flow} flow={flow} counts={d.pipeline[flow] ?? {}} />
          ))}
        </section>
      )}
    </div>
  );
}

const FLOW_TITLE = { offer: 'Offers (FL1)', service: 'Services (FL2)', enrollment: 'Enrollments (FL3)', outcome: 'Outcomes (FL4)' } as const;

/** One flow: proportional segmented bar (2px gaps, hover titles) + every state in flow order with its count. */
function Pipeline({ flow, counts }: { flow: keyof typeof FLOW_TITLE; counts: Record<string, number> }) {
  const states = FLOWS[flow].states as readonly string[];
  const total = states.reduce((a, st) => a + (counts[st] ?? 0), 0);
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between">
        <p className="text-sm font-semibold text-ink">{FLOW_TITLE[flow]}</p>
        <p className="text-xs text-subtle tabular-nums">{total} total</p>
      </div>
      <div className="flex h-3 gap-[2px] overflow-hidden rounded-full bg-raised" role="img" aria-label={`${FLOW_TITLE[flow]} by state`}>
        {states.filter((st) => (counts[st] ?? 0) > 0).map((st, i) => (
          <div
            key={st}
            title={`${stateLabel(st)}: ${counts[st]}`}
            className="grow-x h-full first:rounded-l-full last:rounded-r-full"
            style={{ width: `${((counts[st] ?? 0) / Math.max(total, 1)) * 100}%`, background: `var(--lz-${toneOf(st)}-fg)`, animationDelay: `${i * 60}ms` }}
          />
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-1 text-xs">
        {states.map((st, i) => {
          const n = counts[st] ?? 0;
          return (
            <span key={st} className="flex items-center gap-1">
              {i > 0 && <span className="text-subtle" aria-hidden="true">›</span>}
              <span className={`inline-flex items-center gap-1.5 rounded-[3px] px-1.5 py-0.5 ${n ? `lz-${toneOf(st)}` : 'text-subtle'}`}>
                <span className="font-semibold">{stateLabel(st)}</span>
                <span className="tabular-nums opacity-80">{n}</span>
              </span>
            </span>
          );
        })}
      </div>
    </div>
  );
}

function OfferInbox({ industryId }: { industryId: string }) {
  const qc = useQueryClient();
  const [status, setStatus] = useState('');
  const [thread, setThread] = useState<string | null>(null);
  const [building, setBuilding] = useState<Offer | null>(null);
  const offers = useQuery({ queryKey: ['admin', 'offers', status], queryFn: () => api.adminOffers(status || undefined) });
  const skillNames = useSkillNames(industryId);
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin'] });

  return (
    <div className="space-y-4">
      <select className="input max-w-xs" value={status} onChange={(e) => setStatus(e.target.value)}>
        <option value="">All (except drafts)</option>
        {OFFER_FLOW.states.filter((s) => s !== 'draft').map((s) => <option key={s} value={s}>{stateLabel(s)}</option>)}
      </select>
      {building && <ServiceBuilder offer={building} onDone={() => (setBuilding(null), refresh())} />}
      {offers.isLoading ? <Loading /> : offers.data?.offers.length ? (
        offers.data.offers.map((o) => (
          <div key={o.id} className="card space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold uppercase text-brand-700">{SERVICE_TYPE_LABELS[o.serviceType]} · {o.providerName}</p>
                <p className="font-semibold">{o.title}</p>
              </div>
              <StatusBadge status={o.status} />
              <FlowButtons flow="offer" id={o.id} status={o.status} onDone={refresh} />
              {o.status === 'in_design' && <button className="btn-primary btn-sm" onClick={() => setBuilding(o)}>Build service</button>}
              <button className="btn-secondary btn-sm" onClick={() => setThread(thread === o.id ? null : o.id)}>Thread</button>
            </div>
            <div className="flex flex-wrap gap-1.5">{o.skillIds.map((id) => <span key={id} className="chip">{skillNames[id] ?? id}</span>)}</div>
            {thread === o.id && <Thread offer={o} />}
          </div>
        ))
      ) : <Empty>Inbox is clear.</Empty>}
    </div>
  );
}

/** A3: turn an in-design offer into a draft service. */
function ServiceBuilder({ offer, onDone }: { offer: Offer; onDone: () => void }) {
  const [form, setForm] = useState<ServiceInput>({
    industryId: offer.industryId,
    serviceType: offer.serviceType,
    title: offer.title,
    summary: offer.description.slice(0, 200),
    description: offer.description,
    skillIds: offer.skillIds,
    level: 'intermediate',
    mode: offer.mode,
    schedule: 'flexible',
    seats: offer.capacity,
    costModel: offer.serviceType === 'freelance_project' ? 'paid_gig' : offer.serviceType === 'job_opening' ? 'salaried' : 'free',
    offerIds: [offer.id],
    providerIds: [offer.providerId],
    duration: '',
    targetPersona: '',
  });
  const save = useMutation({ mutationFn: () => api.adminCreateService(form), onSuccess: onDone });
  const set = <K extends keyof ServiceInput>(k: K, v: ServiceInput[K]) => setForm((f) => ({ ...f, [k]: v }));
  return (
    <form className="card space-y-3 border-brand-600" onSubmit={(e) => (e.preventDefault(), save.mutate())}>
      <h3 className="text-lg font-semibold">Build a service from “{offer.title}”</h3>
      <input className="input" value={form.title} onChange={(e) => set('title', e.target.value)} placeholder="Title" />
      <input className="input" value={form.summary} onChange={(e) => set('summary', e.target.value)} placeholder="One-line summary" />
      <textarea className="input min-h-24" value={form.description} onChange={(e) => set('description', e.target.value)} />
      <div className="grid gap-3 md:grid-cols-4">
        <select className="input" value={form.level} onChange={(e) => set('level', e.target.value as ServiceInput['level'])}>{LEVELS.map((l) => <option key={l}>{l}</option>)}</select>
        <select className="input" value={form.mode} onChange={(e) => set('mode', e.target.value as ServiceInput['mode'])}>{MODES.map((m) => <option key={m}>{m}</option>)}</select>
        <select className="input" value={form.schedule} onChange={(e) => set('schedule', e.target.value as ServiceInput['schedule'])}>{SCHEDULES.map((s) => <option key={s}>{s}</option>)}</select>
        <select className="input" value={form.costModel} onChange={(e) => set('costModel', e.target.value as ServiceInput['costModel'])}>{COST_MODELS.map((s) => <option key={s}>{s}</option>)}</select>
        <input className="input" value={form.duration ?? ''} onChange={(e) => set('duration', e.target.value)} placeholder="Duration, e.g. 6 weeks" />
        <input className="input" type="number" value={form.seats ?? ''} onChange={(e) => set('seats', e.target.value ? Number(e.target.value) : null)} placeholder="Seats" />
        <input className="input md:col-span-2" value={form.targetPersona ?? ''} onChange={(e) => set('targetPersona', e.target.value)} placeholder="Target persona" />
      </div>
      <div className="flex gap-2">
        <button className="btn-primary" disabled={save.isPending}>Create draft service</button>
        <button type="button" className="btn-secondary" onClick={onDone}>Cancel</button>
      </div>
      <ErrorNote error={save.error} />
      <p className="text-xs text-muted">Next: send it for provider approval, then publish (Services tab).</p>
    </form>
  );
}

function ServicesTab() {
  const qc = useQueryClient();
  const [status, setStatus] = useState('');
  const q = useQuery({ queryKey: ['admin', 'services', status], queryFn: () => api.adminServices(status || undefined) });
  return (
    <div className="space-y-4">
      <select className="input max-w-xs" value={status} onChange={(e) => setStatus(e.target.value)}>
        <option value="">All states</option>
        {SERVICE_FLOW.states.map((s) => <option key={s} value={s}>{stateLabel(s)}</option>)}
      </select>
      {q.isLoading ? <Loading /> : (
        <div className="card divide-y divide-line p-0">
          {q.data?.services.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
              <Link to={`/services/${s.id}`} className="min-w-0 flex-1 font-medium hover:text-brand-700">{s.title}</Link>
              <span className="text-xs text-muted">{s.industryId} · {s.seatsTaken}{s.seats ? `/${s.seats}` : ''} taken</span>
              <StatusBadge status={s.status} />
              <FlowButtons flow="service" id={s.id} status={s.status} onDone={() => qc.invalidateQueries({ queryKey: ['admin'] })} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function SeekersTab() {
  const [selected, setSelected] = useState<string | null>(null);
  const q = useQuery({ queryKey: ['admin', 'seekers'], queryFn: api.adminSeekers });
  return (
    <div className="grid gap-6 lg:grid-cols-5">
      <div className="card divide-y divide-line p-0 lg:col-span-2">
        {q.isLoading ? <Loading /> : q.data?.seekers.map((s) => (
          <button key={s.userId} onClick={() => setSelected(s.userId)} className={`flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-hover ${selected === s.userId ? 'bg-brand-50' : ''}`}>
            <span className="min-w-0 flex-1">
              <span className="block font-medium">{s.name ?? s.userId}</span>
              <span className="block text-xs text-muted">{s.goalType ? GOAL_TYPE_LABELS[s.goalType] : 'No intake yet'} · {s.currentStatus ? stateLabel(s.currentStatus) : '—'} · {s.activeEnrollments} active</span>
            </span>
            {s.urgency && <StatusBadge status={s.urgency} />}
          </button>
        ))}
      </div>
      <div className="lg:col-span-3">{selected ? <SeekerMatches seekerId={selected} /> : <Empty>Pick a seeker to see ranked matches.</Empty>}</div>
    </div>
  );
}

function SeekerMatches({ seekerId }: { seekerId: string }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin', 'matches', seekerId], queryFn: () => api.adminSeekerMatches(seekerId) });
  const [note, setNote] = useState('');
  const skillNames = useSkillNames(q.data?.need?.industryId);
  const recommend = useMutation({
    mutationFn: (serviceId: string) => api.adminRecommend({ seekerId, serviceId, note: note || null }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin'] }),
  });
  if (q.isLoading) return <Loading />;
  if (!q.data?.need) return <Empty>This seeker has not completed the intake yet.</Empty>;
  const need = q.data.need;
  return (
    <div className="space-y-4">
      <div className="card space-y-2">
        <p className="font-semibold">{GOAL_TYPE_LABELS[need.goalType]} · urgency {need.urgency}</p>
        <div className="flex flex-wrap gap-1.5">{need.targetSkillIds.map((id) => <span key={id} className="chip">{skillNames[id] ?? id}</span>)}</div>
        {need.notes && <p className="text-sm text-muted">“{need.notes}”</p>}
        <input className="input" placeholder="Personal note sent with a recommendation (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      <ErrorNote error={recommend.error} />
      {q.data.matches.length === 0 ? <Empty>No open service fits. This gap shows up in unmet demand.</Empty> : q.data.matches.map((m) => (
        <div key={m.serviceId} className="card flex flex-wrap items-start gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <p className="font-semibold">{m.title}</p>
            <ul className="list-inside list-disc text-sm text-muted">{m.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
          </div>
          <ScoreRing score={m.score} size={46} />
          <button className="btn-primary btn-sm" disabled={recommend.isPending} onClick={() => recommend.mutate(m.serviceId)}>Recommend</button>
        </div>
      ))}
    </div>
  );
}

function EnrollmentsTab() {
  const qc = useQueryClient();
  const [status, setStatus] = useState('applied');
  const q = useQuery({ queryKey: ['admin', 'enrollments', status], queryFn: () => api.adminEnrollments(status || undefined) });
  return (
    <div className="space-y-4">
      <select className="input max-w-xs" value={status} onChange={(e) => setStatus(e.target.value)}>
        <option value="">All states</option>
        {ENROLLMENT_FLOW.states.map((s) => <option key={s} value={s}>{stateLabel(s)}</option>)}
      </select>
      {q.isLoading ? <Loading /> : q.data?.enrollments.length ? (
        <div className="card divide-y divide-line p-0">
          {q.data.enrollments.map((e) => (
            <div key={e.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
              <span className="min-w-0 flex-1"><span className="font-medium">{e.seekerName}</span> <span className="text-muted">→ {e.serviceTitle}</span></span>
              {e.fitScore !== null && <span className="text-xs text-muted">{e.fitScore}% fit</span>}
              <StatusBadge status={e.status} />
              <FlowButtons flow="enrollment" id={e.id} status={e.status} onDone={() => qc.invalidateQueries({ queryKey: ['admin'] })} />
            </div>
          ))}
        </div>
      ) : <Empty>No enrollments in this state.</Empty>}
    </div>
  );
}

function OutcomesTab() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin', 'outcomes'], queryFn: () => api.adminOutcomes() });
  return q.isLoading ? <Loading /> : (
    <div className="card divide-y divide-line p-0">
      {q.data?.outcomes.map((o) => (
        <div key={o.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
          <span className="min-w-0 flex-1 text-sm"><span className="font-medium">{stateLabel(o.kind)}</span> · {o.seekerId}{o.detail ? ` · ${o.detail}` : ''}</span>
          <StatusBadge status={o.status} />
          {nextStates(OUTCOME_FLOW, o.status, 'admin').length > 0 && (
            <FlowButtons flow="outcome" id={o.id} status={o.status} onDone={() => qc.invalidateQueries({ queryKey: ['admin'] })} />
          )}
        </div>
      ))}
    </div>
  );
}
