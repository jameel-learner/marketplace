/**
 * Facilitator console (flowchart: "Facilitators · Match donors and recipients, finalize").
 * Curate donor offers into services, match recipients with explained scores, manage
 * enrollments, then finalize matches into training batches and projects with timelines.
 * @feature A1 A2 A3 A6 A7 A8 A9 A11 A14 A17 A19 A20 A21 CH10
 */
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  COST_MODEL_LABELS,
  COST_MODELS,
  DELIVERY_KIND_LABELS,
  ENROLLMENT_FLOW,
  FLOWS,
  GOAL_TYPE_LABELS,
  LEVELS,
  MODES,
  NEED_HORIZON_LABELS,
  OFFER_FLOW,
  OUTCOME_FLOW,
  SCHEDULES,
  SERVICE_FLOW,
  SERVICE_TYPE_LABELS,
  deliveryKindFor,
  familyOf,
  nextStates,
  stateLabel,
  type Delivery,
  type DeliveryKind,
  type Enrollment,
  type FlowId,
  type MilestoneInput,
  type Offer,
  type ServiceInput,
  type ServiceType,
} from '@bridge/shared';
import { api, useMe, useSkillNames } from '../api';
import { DeliveryCard } from '../components/Delivery';
import { Empty, ErrorNote, ICONS, Icon, Loading, PageHeader, ScoreRing, StatTile, StatusBadge, TypeTile, toneOf } from '../components/ui';
import { BuilderChapterPicker } from '../modules/chapters/ServiceChapters';
import { stagger } from '../lib/motion';
import { Thread } from './Donor';
import { RoleChip } from './Recipient';
import { TeamTab } from './Team';
import { PeopleTab } from './People';

const TABS = ['Overview', 'People', 'Provider offers', 'Services', 'Match job seekers', 'Enrollments', 'Batches & projects', 'Outcomes', 'Team'] as const;
type Tab = (typeof TABS)[number];

export function FacilitatorPage() {
  const { data: me, isLoading } = useMe();
  const [tab, setTab] = useState<Tab>('Overview');
  const [recipient, setRecipient] = useState<string | null>(null);
  if (isLoading) return <Loading />;
  const isAdmin = me?.roles.includes('admin') || me?.roles.includes('super_admin');
  if (!me || !isAdmin) return <Empty>The facilitator console is for Bridge facilitators.</Empty>;
  return (
    <div className="space-y-6">
      <PageHeader
        crumbs={[{ label: 'Facilitate' }]}
        title={<span className="flex items-center gap-3"><RoleChip tone="facilitator" />Facilitator console</span>}
        byline={`${me.name ?? me.email} · match opportunity providers and job seekers, then finalize them into training batches and projects`}
      />
      <div className="flex flex-wrap gap-1 border-b-2 border-line" role="tablist">
        {TABS.filter((t) => t !== 'Team' || me.roles.includes('super_admin')).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`-mb-0.5 border-b-2 px-2 py-2 text-sm font-medium transition-colors ${tab === t ? 'border-brand-700 text-brand-700' : 'border-transparent text-muted hover:text-ink'}`}>
            {t}
          </button>
        ))}
      </div>
      {tab === 'Overview' && <Overview go={setTab} />}
      {tab === 'Provider offers' && <OfferInbox industryId={me.profile.industryId ?? 'it'} />}
      {tab === 'Services' && <ServicesTab />}
      {tab === 'People' && (
        <PeopleTab
          openOffers={() => setTab('Provider offers')}
          openRecipient={(id) => (setRecipient(id), setTab('Match job seekers'))}
          openEnrollments={() => setTab('Enrollments')}
        />
      )}
      {tab === 'Match job seekers' && <MatchTab initial={recipient} />}
      {tab === 'Enrollments' && <EnrollmentsTab />}
      {tab === 'Batches & projects' && <DeliveriesTab />}
      {tab === 'Outcomes' && <OutcomesTab />}
      {tab === 'Team' && me.roles.includes('super_admin') && <TeamTab />}
    </div>
  );
}

/** Buttons for every move the facilitator may make, straight from flows.ts. */
function FlowButtons({ flow, id, status, onDone }: { flow: FlowId; id: string; status: string; onDone: () => void }) {
  const move = useMutation({ mutationFn: (to: string) => api.transition(flow, id, to), onSuccess: onDone });
  // A3: an offer is converted only by "Build service" (it creates the service too), never by a bare status button.
  const options = nextStates(FLOWS[flow], status, 'admin').filter((to) => !(flow === 'offer' && to === 'converted'));
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {options.map((to) => (
        <button key={to} className={['declined', 'rejected', 'dropped', 'archived', 'cancelled'].includes(to) ? 'btn-secondary btn-sm' : 'btn-primary btn-sm'} disabled={move.isPending} onClick={() => move.mutate(to)}>
          {stateLabel(to)}
        </button>
      ))}
      {move.error && <ErrorNote error={move.error} />}
    </span>
  );
}

// ── Overview ────────────────────────────────────────────────────────────────

function Overview({ go }: { go: (t: Tab) => void }) {
  const r = useQuery({ queryKey: ['admin', 'report'], queryFn: api.adminReport });
  if (r.isLoading) return <Loading variant="cards" count={6} />;
  const d = r.data;
  const tiles: { label: string; value: number | undefined; icon: string; hue: string; caption: string }[] = [
    { label: 'Opportunity providers', value: d?.providers, icon: ICONS.gift, hue: 'var(--t-3)', caption: 'Giving offerings and listings' },
    { label: 'Job seekers', value: d?.seekers, icon: ICONS.hand, hue: 'var(--t-8)', caption: 'Asking for something' },
    { label: 'Published services', value: d?.publishedServices, icon: ICONS.layers, hue: 'var(--t-1)', caption: 'Live in the catalogue' },
    { label: 'Offers awaiting review', value: d?.offersAwaitingReview, icon: ICONS.inbox, hue: 'var(--t-2)', caption: 'Your provider queue' },
    { label: 'Ready to finalize', value: d?.awaitingFinalize, icon: ICONS.calendar, hue: 'var(--t-7)', caption: 'Accepted, not yet in a batch or project' },
    { label: 'Verified outcomes', value: d?.verifiedOutcomes, icon: ICONS.check, hue: 'var(--t-6)', caption: 'Hires, gigs, certificates' },
  ];
  return (
    <div className="space-y-8">
      <FlowStrip go={go} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {tiles.map((t, i) => <StatTile key={t.label} index={i} {...t} />)}
      </div>
      {d && (
        <section className="card space-y-5">
          <div>
            <h2 className="text-lg font-semibold text-ink">Workflow pipelines</h2>
            <p className="text-sm text-subtle">Live count of items in every state of each audited workflow (FL1–FL5). States and order come from the same flow definitions the API enforces.</p>
          </div>
          {(['offer', 'service', 'enrollment', 'delivery', 'outcome'] as const).map((flow) => (
            <Pipeline key={flow} flow={flow} counts={d.pipeline[flow] ?? {}} />
          ))}
        </section>
      )}
    </div>
  );
}

/** The marketplace flowchart as the console's map: each step opens its tab. */
function FlowStrip({ go }: { go: (t: Tab) => void }) {
  const steps: { label: string; sub: string; tab: Tab; icon: string; hue: string }[] = [
    { label: 'Provider offers', sub: 'Offerings and company listings', tab: 'Provider offers', icon: ICONS.gift, hue: 'var(--lz-success-fg)' },
    { label: 'Match job seekers', sub: 'Short- and long-term needs', tab: 'Match job seekers', icon: ICONS.hand, hue: 'var(--lz-removed-fg)' },
    { label: 'Enrollments', sub: 'Accept, waitlist, start', tab: 'Enrollments', icon: ICONS.route, hue: 'var(--c-brand-700)' },
    { label: 'Finalize', sub: 'Training batches and projects', tab: 'Batches & projects', icon: ICONS.calendar, hue: 'var(--c-sun-700)' },
  ];
  return (
    <ol className="grid gap-2 md:grid-cols-4" aria-label="Facilitation flow">
      {steps.map((s, i) => (
        <li key={s.label} className="animate-in relative" style={stagger(i, 60)}>
          <button onClick={() => go(s.tab)} className="group flex w-full items-center gap-3 rounded-lg border border-line bg-card p-3 text-left transition-all hover:-translate-y-0.5 hover:border-brand-600 hover:shadow-md">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white shadow-sm" style={{ background: s.hue }}><Icon d={s.icon} /></span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-ink group-hover:text-brand-700">{i + 1}. {s.label}</span>
              <span className="block truncate text-xs text-subtle">{s.sub}</span>
            </span>
          </button>
          {i < steps.length - 1 && <span className="absolute -right-2 top-1/2 z-10 hidden -translate-y-1/2 text-subtle md:block" aria-hidden="true">›</span>}
        </li>
      ))}
    </ol>
  );
}

const FLOW_TITLE = {
  offer: 'Provider offers (FL1)',
  service: 'Services (FL2)',
  enrollment: 'Enrollments (FL3)',
  delivery: 'Batches & projects (FL5)',
  outcome: 'Outcomes (FL4)',
} as const;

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

// ── Donor offers (A1, A2, A3) ───────────────────────────────────────────────

function OfferInbox({ industryId }: { industryId: string }) {
  const qc = useQueryClient();
  const [status, setStatus] = useState('');
  const [family, setFamily] = useState<'' | 'offering' | 'listing'>('');
  const [thread, setThread] = useState<string | null>(null);
  const [building, setBuilding] = useState<Offer | null>(null);
  const offers = useQuery({ queryKey: ['admin', 'offers', status], queryFn: () => api.adminOffers(status || undefined) });
  const skillNames = useSkillNames(industryId);
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin'] });
  const list = (offers.data?.offers ?? []).filter((o) => !family || familyOf(o.serviceType) === family);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <select className="input w-auto" value={family} onChange={(e) => setFamily(e.target.value as typeof family)} aria-label="Family">
          <option value="">Offerings and company listings</option>
          <option value="offering">Offerings only</option>
          <option value="listing">Company listings only</option>
        </select>
        <select className="input w-auto" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="State">
          <option value="">All states (except drafts)</option>
          {OFFER_FLOW.states.filter((s) => s !== 'draft').map((s) => <option key={s} value={s}>{stateLabel(s)}</option>)}
        </select>
      </div>
      {building && <ServiceBuilder offer={building} onDone={() => (setBuilding(null), refresh())} />}
      {offers.isLoading ? <Loading /> : list.length ? (
        list.map((o) => (
          <div key={o.id} className="card space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <TypeTile type={o.serviceType} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="overline">{familyOf(o.serviceType) === 'listing' ? 'Company listing' : 'Offering'} · {SERVICE_TYPE_LABELS[o.serviceType]} · {o.company ?? o.providerName}</p>
                <p className="font-semibold">{o.title}</p>
              </div>
              <span className="chip">{COST_MODEL_LABELS[o.costModel]}{o.costNote ? `: ${o.costNote}` : ''}</span>
              <StatusBadge status={o.status} />
              <FlowButtons flow="offer" id={o.id} status={o.status} onDone={refresh} />
              {o.status === 'in_design' && <button className="btn-primary btn-sm" onClick={() => setBuilding(o)} title="Creates the service from this offer and marks the offer converted">Build service</button>}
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
    costModel: offer.costModel,
    budget: offer.costNote ?? '',
    offerIds: [offer.id],
    providerIds: [offer.providerId],
    duration: '',
    targetPersona: '',
  });
  const [chapterIds, setChapterIds] = useState<string[]>([]);
  const save = useMutation({
    mutationFn: async () => {
      const { service } = await api.adminCreateService(form);
      // CH10: list the new service in the chosen chapters (chapters module only).
      if (chapterIds.length) await api.setServiceChapters(service.id, { chapterIds });
    },
    onSuccess: onDone,
  });
  const set = <K extends keyof ServiceInput>(k: K, v: ServiceInput[K]) => setForm((f) => ({ ...f, [k]: v }));
  return (
    <form className="card space-y-3 border-brand-600" onSubmit={(e) => (e.preventDefault(), save.mutate())}>
      <h3 className="text-lg font-semibold">Build a service from “{offer.title}”</h3>
      <input className="input" value={form.title} onChange={(e) => set('title', e.target.value)} placeholder="Title" />
      <input className="input" value={form.summary} onChange={(e) => set('summary', e.target.value)} placeholder="One-line summary" />
      <textarea className="input min-h-24" value={form.description} onChange={(e) => set('description', e.target.value)} />
      <div className="grid gap-3 md:grid-cols-4">
        <select className="input" value={form.level} onChange={(e) => set('level', e.target.value as ServiceInput['level'])}>{LEVELS.map((l) => <option key={l} value={l}>{stateLabel(l)}</option>)}</select>
        <select className="input" value={form.mode} onChange={(e) => set('mode', e.target.value as ServiceInput['mode'])}>{MODES.map((m) => <option key={m} value={m}>{stateLabel(m)}</option>)}</select>
        <select className="input" value={form.schedule} onChange={(e) => set('schedule', e.target.value as ServiceInput['schedule'])}>{SCHEDULES.map((s) => <option key={s} value={s}>{stateLabel(s)}</option>)}</select>
        <select className="input" value={form.costModel} onChange={(e) => set('costModel', e.target.value as ServiceInput['costModel'])}>{COST_MODELS.map((s) => <option key={s} value={s}>{COST_MODEL_LABELS[s]}</option>)}</select>
        <input className="input" value={form.budget ?? ''} onChange={(e) => set('budget', e.target.value)} placeholder="Amount or terms" />
        <input className="input" value={form.duration ?? ''} onChange={(e) => set('duration', e.target.value)} placeholder="Duration, e.g. 6 weeks" />
        <input className="input" type="number" value={form.seats ?? ''} onChange={(e) => set('seats', e.target.value ? Number(e.target.value) : null)} placeholder="Seats or openings" />
        <input className="input" value={form.targetPersona ?? ''} onChange={(e) => set('targetPersona', e.target.value)} placeholder="Target persona" />
      </div>
      <BuilderChapterPicker industryId={form.industryId} value={chapterIds} onChange={setChapterIds} />
      <div className="flex gap-2">
        <button className="btn-primary" disabled={save.isPending}>Create draft service</button>
        <button type="button" className="btn-secondary" onClick={onDone}>Cancel</button>
      </div>
      <ErrorNote error={save.error} />
      <p className="text-xs text-muted">Next: send it for the provider's approval, then publish (Services tab).</p>
    </form>
  );
}

function ServicesTab() {
  const qc = useQueryClient();
  const [status, setStatus] = useState('');
  const q = useQuery({ queryKey: ['admin', 'services', status], queryFn: () => api.adminServices(status || undefined) });
  return (
    <div className="space-y-4">
      <select className="input w-auto" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="State">
        <option value="">All states</option>
        {SERVICE_FLOW.states.map((s) => <option key={s} value={s}>{stateLabel(s)}</option>)}
      </select>
      {q.isLoading ? <Loading /> : (
        <div className="card divide-y divide-line p-0">
          {q.data?.services.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
              <TypeTile type={s.serviceType} size="sm" />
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

// ── Match recipients (A7, A8, A9) ───────────────────────────────────────────

function MatchTab({ initial = null }: { initial?: string | null }) {
  const [selected, setSelected] = useState<string | null>(initial);
  const q = useQuery({ queryKey: ['admin', 'seekers'], queryFn: api.adminSeekers });
  return (
    <div className="grid gap-6 lg:grid-cols-5">
      <div className="card divide-y divide-line self-start p-0 lg:col-span-2">
        <p className="overline px-4 py-2">Job seekers, most urgent first</p>
        {q.isLoading ? <Loading /> : q.data?.seekers.map((s) => (
          <button key={s.userId} onClick={() => setSelected(s.userId)} className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-hover ${selected === s.userId ? 'bg-brand-50' : ''}`}>
            <span className="min-w-0 flex-1">
              <span className="block font-medium">{s.name ?? s.userId}</span>
              <span className="block text-xs text-muted">{s.goalType ? GOAL_TYPE_LABELS[s.goalType] : 'No needs yet'} · {s.currentStatus ? stateLabel(s.currentStatus) : '—'} · {s.activeEnrollments} active</span>
            </span>
            {s.urgency && <StatusBadge status={s.urgency} />}
          </button>
        ))}
      </div>
      <div className="lg:col-span-3">{selected ? <RecipientMatches seekerId={selected} /> : <Empty>Pick a job seeker to see their needs and ranked matches.</Empty>}</div>
    </div>
  );
}

function RecipientMatches({ seekerId }: { seekerId: string }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin', 'matches', seekerId], queryFn: () => api.adminSeekerMatches(seekerId) });
  const [note, setNote] = useState('');
  const skillNames = useSkillNames(q.data?.need?.industryId);
  const recommend = useMutation({
    mutationFn: (serviceId: string) => api.adminRecommend({ seekerId, serviceId, note: note || null }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin'] }),
  });
  if (q.isLoading) return <Loading />;
  if (!q.data?.need) return <Empty>This job seeker has not added a need yet.</Empty>;
  const needs = q.data.needs;
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {(['short', 'long'] as const).map((h) => {
          const n = needs?.[h];
          return (
            <div key={h} className="card space-y-1.5">
              <p className={`overline ${h === 'short' ? 'text-brand-700' : 'text-sun-700'}`}>{NEED_HORIZON_LABELS[h]}</p>
              {n ? (
                <>
                  <p className="font-semibold">{GOAL_TYPE_LABELS[n.goalType]} · urgency {n.urgency}</p>
                  <div className="flex flex-wrap gap-1">{n.targetSkillIds.map((id) => <span key={id} className="chip">{skillNames[id] ?? id}</span>)}</div>
                  {n.notes && <p className="text-xs italic text-muted">“{n.notes}”</p>}
                </>
              ) : <p className="text-sm text-subtle">Not shared</p>}
            </div>
          );
        })}
      </div>
      <input className="input" placeholder="Personal note sent with a recommendation (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
      <ErrorNote error={recommend.error} />
      {q.data.matches.length === 0 ? <Empty>No open service fits. This gap shows up in unmet demand.</Empty> : q.data.matches.map((m, i) => (
        <div key={m.serviceId} className="card animate-in flex flex-wrap items-start gap-3" style={stagger(i, 40)}>
          <TypeTile type={m.serviceType} size="sm" />
          <div className="min-w-0 flex-1 space-y-1">
            <p className="font-semibold">{m.title}</p>
            <ul className="list-inside list-disc text-sm text-muted">{m.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
          </div>
          {m.horizon && <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${m.horizon === 'short' ? 'lz-inprogress' : 'lz-moved'}`}>{NEED_HORIZON_LABELS[m.horizon]}</span>}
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
      <select className="input w-auto" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="State">
        <option value="">All states</option>
        {ENROLLMENT_FLOW.states.map((s) => <option key={s} value={s}>{stateLabel(s)}</option>)}
      </select>
      {q.isLoading ? <Loading /> : q.data?.enrollments.length ? (
        <div className="card divide-y divide-line p-0">
          {q.data.enrollments.map((e) => (
            <div key={e.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
              <TypeTile type={e.serviceType} size="sm" />
              <span className="min-w-0 flex-1"><span className="font-medium">{e.seekerName}</span> <span className="text-muted">→ {e.serviceTitle}</span></span>
              {e.fitScore !== null && <span className="text-xs text-muted">{e.fitScore}% fit</span>}
              {e.deliveryId && <span className="chip">Finalized</span>}
              <StatusBadge status={e.status} />
              <FlowButtons flow="enrollment" id={e.id} status={e.status} onDone={() => qc.invalidateQueries({ queryKey: ['admin'] })} />
            </div>
          ))}
        </div>
      ) : <Empty>No enrollments in this state.</Empty>}
    </div>
  );
}

// ── Finalize: training batches and projects (A19, FL5) ──────────────────────

const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (n: number) => iso(new Date(Date.now() + n * 86_400_000));

/** Sensible default timelines; the facilitator edits them before saving. */
function defaultMilestones(kind: DeliveryKind): MilestoneInput[] {
  return kind === 'batch'
    ? [
        { title: 'Orientation', dueOn: addDays(7) },
        { title: 'Mid-batch review', dueOn: addDays(28) },
        { title: 'Capstone and certificate', dueOn: addDays(49) },
      ]
    : [
        { title: 'Kick-off and access', dueOn: addDays(7) },
        { title: 'First delivery', dueOn: addDays(28) },
        { title: 'Handover and sign-off', dueOn: addDays(49) },
      ];
}

function DeliveriesTab() {
  const [kind, setKind] = useState<'' | DeliveryKind>('');
  const deliveries = useQuery({ queryKey: ['admin', 'deliveries', kind], queryFn: () => api.adminDeliveries(kind || undefined) });
  const queue = useQuery({ queryKey: ['admin', 'finalize-queue'], queryFn: () => api.adminEnrollments(undefined, { unassigned: true }) });
  const list = deliveries.data?.deliveries ?? [];
  const counts = { all: list.length, live: list.filter((d) => d.status === 'in_progress').length };

  return (
    <div className="space-y-8">
      <FinalizeQueue enrollments={queue.data?.enrollments ?? []} loading={queue.isLoading} deliveries={list} />
      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2 border-b border-line pb-2">
          <h2 className="text-xl font-semibold">Training batches & projects <span className="text-sm font-normal text-subtle">{counts.all} · {counts.live} running</span></h2>
          <div className="flex gap-1" role="group" aria-label="Kind">
            {(['', 'batch', 'project'] as const).map((k) => (
              <button key={k || 'all'} onClick={() => setKind(k)} className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${kind === k ? 'bg-primary text-on-primary' : 'bg-raised text-muted hover:text-ink'}`}>
                {k === 'batch' ? 'Training batches' : k === 'project' ? 'Projects' : 'All'}
              </button>
            ))}
          </div>
        </div>
        {deliveries.isLoading ? <Loading variant="cards" count={4} /> : list.length === 0 ? <Empty>Nothing finalized yet.</Empty> : (
          <div className="grid gap-4 xl:grid-cols-2">
            {list.map((d, i) => (
              <DeliveryCard key={d.id} delivery={d} actor="admin" index={i}>
                {(d.status === 'planned' || d.status === 'in_progress') && <AddMilestone delivery={d} />}
              </DeliveryCard>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

/** Accepted or started enrollments not yet in a batch or project, grouped by service. */
function FinalizeQueue({ enrollments, loading, deliveries }: { enrollments: Enrollment[]; loading: boolean; deliveries: Delivery[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const groups = useMemo(() => {
    const m = new Map<string, { serviceId: string; title: string; type: ServiceType; items: Enrollment[] }>();
    for (const e of enrollments) {
      const g = m.get(e.serviceId) ?? { serviceId: e.serviceId, title: e.serviceTitle, type: e.serviceType, items: [] };
      g.items.push(e);
      m.set(e.serviceId, g);
    }
    return [...m.values()];
  }, [enrollments]);

  return (
    <section className="card space-y-4 border-sun-400 bg-gradient-to-br from-sun-100/60 to-card">
      <div>
        <h2 className="flex items-center gap-2 text-lg font-semibold"><Icon d={ICONS.flag} className="h-5 w-5 text-sun-700" /> Ready to finalize <span className="text-sm font-normal text-subtle">{enrollments.length}</span></h2>
        <p className="text-sm text-muted">Matched job seekers who are accepted but not yet placed. Offerings run as training batches; company listings run as projects. Each gets a timeline.</p>
      </div>
      {loading ? <Loading /> : groups.length === 0 ? <p className="text-sm text-subtle">Everyone accepted is already in a batch or project.</p> : (
        <div className="space-y-3">
          {groups.map((g) => {
            const kind = deliveryKindFor(g.type);
            const existing = deliveries.filter((d) => d.serviceId === g.serviceId && (d.status === 'planned' || d.status === 'in_progress'));
            return (
              <div key={g.serviceId} className="rounded-lg border border-line bg-card p-3">
                <div className="flex flex-wrap items-center gap-3">
                  <TypeTile type={g.type} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="overline">{SERVICE_TYPE_LABELS[g.type]} → {DELIVERY_KIND_LABELS[kind]}</p>
                    <p className="font-semibold text-ink">{g.title}</p>
                    <p className="text-xs text-muted">{g.items.map((e) => e.seekerName).join(', ')}</p>
                  </div>
                  <button className="btn-primary btn-sm" onClick={() => setOpen(open === g.serviceId ? null : g.serviceId)}>
                    {open === g.serviceId ? 'Close' : `Finalize into a ${kind === 'batch' ? 'batch' : 'project'}`}
                  </button>
                </div>
                {open === g.serviceId && (
                  <FinalizeForm serviceId={g.serviceId} serviceTitle={g.title} kind={kind} candidates={g.items} existing={existing} onDone={() => setOpen(null)} />
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function FinalizeForm({ serviceId, serviceTitle, kind, candidates, existing, onDone }: {
  serviceId: string; serviceTitle: string; kind: DeliveryKind; candidates: Enrollment[]; existing: Delivery[]; onDone: () => void;
}) {
  const qc = useQueryClient();
  const [target, setTarget] = useState<string>('new');
  const [picked, setPicked] = useState<string[]>(candidates.map((e) => e.id));
  const [title, setTitle] = useState(`${serviceTitle.split(':')[0]} · ${kind === 'batch' ? 'batch' : 'project'} ${new Date().toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}`);
  const [startsOn, setStartsOn] = useState(addDays(3));
  const [endsOn, setEndsOn] = useState(addDays(52));
  const [milestones, setMilestones] = useState<MilestoneInput[]>(defaultMilestones(kind));
  const done = () => (qc.invalidateQueries({ queryKey: ['admin'] }), qc.invalidateQueries({ queryKey: ['deliveries'] }), onDone());
  const save = useMutation({
    mutationFn: () =>
      target === 'new'
        ? api.adminCreateDelivery({ serviceId, title, startsOn, endsOn, milestones, enrollmentIds: picked })
        : api.adminAddDeliveryMembers(target, picked),
    onSuccess: done,
  });
  const setMs = (i: number, patch: Partial<MilestoneInput>) => setMilestones((ms) => ms.map((m, j) => (j === i ? { ...m, ...patch } : m)));

  return (
    <form className="mt-3 space-y-3 border-t border-line pt-3" onSubmit={(e) => (e.preventDefault(), save.mutate())}>
      <div>
        <span className="label">Job seekers to place</span>
        <div className="flex flex-wrap gap-2">
          {candidates.map((e) => (
            <label key={e.id} className="flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-sm">
              <input type="checkbox" checked={picked.includes(e.id)} onChange={() => setPicked((p) => (p.includes(e.id) ? p.filter((x) => x !== e.id) : [...p, e.id]))} />
              {e.seekerName} <StatusBadge status={e.status} />
            </label>
          ))}
        </div>
      </div>
      {existing.length > 0 && (
        <div>
          <label className="label">Place into</label>
          <select className="input w-auto" value={target} onChange={(e) => setTarget(e.target.value)}>
            <option value="new">A new {DELIVERY_KIND_LABELS[kind].toLowerCase()}</option>
            {existing.map((d) => <option key={d.id} value={d.id}>{d.title} ({stateLabel(d.status)})</option>)}
          </select>
        </div>
      )}
      {target === 'new' && (
        <>
          <div className="grid gap-3 sm:grid-cols-[1fr_auto_auto]">
            <div><label className="label">Title</label><input className="input" required minLength={3} value={title} onChange={(e) => setTitle(e.target.value)} /></div>
            <div><label className="label">Starts</label><input type="date" className="input" required value={startsOn} onChange={(e) => setStartsOn(e.target.value)} /></div>
            <div><label className="label">Ends</label><input type="date" className="input" required min={startsOn} value={endsOn} onChange={(e) => setEndsOn(e.target.value)} /></div>
          </div>
          <div className="space-y-2">
            <span className="label">Timeline</span>
            {milestones.map((m, i) => (
              <div key={i} className="flex gap-2">
                <span className="flex h-9 w-7 items-center justify-center text-xs font-bold text-subtle">{i + 1}</span>
                <input className="input" value={m.title} onChange={(e) => setMs(i, { title: e.target.value })} aria-label={`Milestone ${i + 1}`} />
                <input type="date" className="input w-auto" value={m.dueOn} min={startsOn} max={endsOn} onChange={(e) => setMs(i, { dueOn: e.target.value })} aria-label={`Milestone ${i + 1} date`} />
                <button type="button" className="btn-subtle h-9 px-2" aria-label="Remove milestone" onClick={() => setMilestones((ms) => ms.filter((_, j) => j !== i))}><Icon d={ICONS.trash} /></button>
              </div>
            ))}
            {milestones.length < 20 && (
              <button type="button" className="btn-subtle btn-sm" onClick={() => setMilestones((ms) => [...ms, { title: '', dueOn: endsOn }])}>+ Add milestone</button>
            )}
          </div>
        </>
      )}
      <div className="flex gap-2">
        <button className="btn-primary" disabled={save.isPending || picked.length === 0 || milestones.some((m) => m.title.trim().length < 2)}>
          {target === 'new' ? `Create ${DELIVERY_KIND_LABELS[kind].toLowerCase()} with ${picked.length}` : `Add ${picked.length}`}
        </button>
        <button type="button" className="btn-secondary" onClick={onDone}>Cancel</button>
      </div>
      <ErrorNote error={save.error} />
    </form>
  );
}

function AddMilestone({ delivery }: { delivery: Delivery }) {
  const qc = useQueryClient();
  const [title, setTitle] = useState('');
  const [dueOn, setDueOn] = useState(delivery.endsOn);
  const add = useMutation({
    mutationFn: () => api.adminAddMilestone(delivery.id, { title, dueOn }),
    onSuccess: () => (setTitle(''), qc.invalidateQueries({ queryKey: ['admin'] })),
  });
  return (
    <form className="flex flex-wrap gap-2" onSubmit={(e) => (e.preventDefault(), title.trim().length >= 2 && add.mutate())}>
      <input className="input h-8 min-w-40 flex-1 text-xs" placeholder="Add a milestone" value={title} onChange={(e) => setTitle(e.target.value)} />
      <input type="date" className="input h-8 w-auto text-xs" value={dueOn} onChange={(e) => setDueOn(e.target.value)} aria-label="Due date" />
      <button className="btn-secondary btn-sm" disabled={add.isPending}>Add</button>
      {add.error && <div className="w-full"><ErrorNote error={add.error} /></div>}
    </form>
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
