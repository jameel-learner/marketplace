/**
 * Donor page (flowchart: "I am a donor · Give something"): details and profile (P2),
 * Offerings with their cost (P14), Company listings: jobs, gigs and franchises (P15),
 * the co-design thread (P4), service approval (P5) and the batches and projects I run (P8, A19).
 * @feature P2 P3 P4 P5 P8 P14 P15
 */
import { useState } from 'react';
import { Link } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  COST_MODEL_LABELS,
  COST_MODELS_BY_FAMILY,
  ENROLLMENT_FLOW,
  deliveryKindFor,
  LISTING_TYPES,
  MODES,
  OFFERING_TYPES,
  OFFER_FLOW,
  PROVIDER_TYPES,
  ROLE_LABELS,
  SERVICE_FLOW,
  SERVICE_TYPE_LABELS,
  familyOf,
  nextStates,
  stateLabel,
  type Delivery,
  type Enrollment,
  type Me,
  type Offer,
  type OfferFamily,
  type OfferInput,
  type ProfileInput,
} from '@bridge/shared';
import { api, profileInput, useMe, useMyDeliveries, useSkillNames, useTaxonomy } from '../api';
import { BatchForm, DeliveryCard } from '../components/Delivery';
import { Empty, ErrorNote, ICONS, Icon, Loading, PageHeader, StatTile, StatusBadge, TypeTile, initials } from '../components/ui';
import { stagger } from '../lib/motion';
import { RoleChip } from './Recipient';

export function DonorPage() {
  const { data: me, isLoading } = useMe();
  const isDonor = !!me?.roles.includes('provider');
  const offers = useQuery({ queryKey: ['my-offers'], queryFn: api.myOffers, enabled: isDonor });
  const services = useQuery({ queryKey: ['my-services'], queryFn: api.myServices, enabled: isDonor });
  const deliveries = useMyDeliveries(isDonor);

  if (isLoading) return <Loading />;
  if (!me) return <p>Please <Link className="text-brand-700" to="/login?as=donor">sign in</Link>.</p>;
  if (!isDonor) return <Empty>This page is for opportunity providers. Your account is set up as a {me.roles.map((r) => ROLE_LABELS[r]).join(' and ')}.</Empty>;

  const all = offers.data?.offers ?? [];
  const running = (deliveries.data?.deliveries ?? []).filter((d) => d.members !== null);
  const reached = running.reduce((a, d) => a + d.memberCount, 0);

  return (
    <div className="space-y-8">
      <PageHeader
        crumbs={[{ label: 'Opportunity provider page' }]}
        title={<span className="flex items-center gap-3"><RoleChip tone="donor" />{me.name ?? me.email}</span>}
        byline="I can help. Describe your offerings and opportunities (jobs, internships, training, space); a facilitator shapes each into a service, matches job seekers and runs it as a batch or project with you."
      />

      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <DonorProfile me={me} />
        <div className="grid grid-cols-2 gap-3 self-start">
          <StatTile index={0} label="Offerings" value={offers.data ? all.filter((o) => familyOf(o.serviceType) === 'offering').length : undefined} icon={ICONS.gift} hue="var(--t-3)" />
          <StatTile index={1} label="Company listings" value={offers.data ? all.filter((o) => familyOf(o.serviceType) === 'listing').length : undefined} icon={ICONS.building} hue="var(--t-1)" />
          <StatTile index={2} label="Live services" value={services.data?.services.filter((s) => ['published', 'enrollment_closed', 'in_delivery'].includes(s.status)).length} icon={ICONS.layers} hue="var(--t-7)" />
          <StatTile index={3} label="People in my batches" value={deliveries.data ? reached : undefined} icon={ICONS.users} hue="var(--t-2)" />
        </div>
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <FamilyPanel family="offering" me={me} offers={all.filter((o) => familyOf(o.serviceType) === 'offering')} loading={offers.isLoading} />
        <FamilyPanel family="listing" me={me} offers={all.filter((o) => familyOf(o.serviceType) === 'listing')} loading={offers.isLoading} />
      </div>

      <ServicesToApprove />

      <ApplicationsAndQueue running={running} />

      <section className="space-y-3">
        <h2 className="flex items-center gap-2 border-b border-line pb-2 text-xl font-semibold"><Icon d={ICONS.calendar} className="h-5 w-5 text-brand-700" /> Batches & projects I run</h2>
        {deliveries.isLoading ? <Loading /> : running.length === 0 ? (
          <Empty>When facilitators finalize matched job seekers into a batch or project for your service, it appears here with its timeline.</Empty>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">{running.map((d, i) => <DeliveryCard key={d.id} delivery={d} actor="provider" index={i} />)}</div>
        )}
      </section>
    </div>
  );
}

// ── Details and profile (P2) ────────────────────────────────────────────────

function DonorProfile({ me }: { me: Me }) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<ProfileInput>(() => profileInput(me));
  const save = useMutation({ mutationFn: () => api.updateProfile(form), onSuccess: (r) => (qc.setQueryData(['me'], r.me), setEditing(false)) });
  const set = <K extends keyof ProfileInput>(k: K, v: ProfileInput[K]) => setForm((f) => ({ ...f, [k]: v }));
  const p = me.profile;

  return (
    <section className="card animate-in space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-semibold"><Icon d={ICONS.user} className="h-5 w-5 text-brand-700" /> Details and profile</h2>
        {!editing && <button className="btn-secondary btn-sm" onClick={() => (setForm(profileInput(me)), setEditing(true))}>Edit</button>}
      </div>
      {editing ? (
        <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => (e.preventDefault(), save.mutate())}>
          <div><label className="label">Name</label><input className="input" required minLength={2} value={form.name ?? ''} onChange={(e) => set('name', e.target.value)} /></div>
          <div><label className="label">Company or organisation</label><input className="input" value={form.organisation ?? ''} onChange={(e) => set('organisation', e.target.value || null)} placeholder="Used on your company listings" /></div>
          <div className="sm:col-span-2"><label className="label">Headline</label><input className="input" value={form.headline ?? ''} onChange={(e) => set('headline', e.target.value || null)} /></div>
          <div>
            <label className="label">I mainly give as a…</label>
            <select className="input" value={form.providerType ?? ''} onChange={(e) => set('providerType', (e.target.value || null) as ProfileInput['providerType'])}>
              <option value="">Choose</option>
              {PROVIDER_TYPES.map((t) => <option key={t} value={t}>{stateLabel(t)}</option>)}
            </select>
          </div>
          <div><label className="label">Location</label><input className="input" value={form.location ?? ''} onChange={(e) => set('location', e.target.value || null)} /></div>
          <div><label className="label">Years of experience</label><input type="number" min={0} max={60} className="input" value={form.yearsExperience ?? ''} onChange={(e) => set('yearsExperience', e.target.value ? Number(e.target.value) : null)} /></div>
          <div><label className="label">Hours a week I can give</label><input type="number" min={0} max={60} className="input" value={form.weeklyHours ?? ''} onChange={(e) => set('weeklyHours', e.target.value ? Number(e.target.value) : null)} /></div>
          <div className="sm:col-span-2"><label className="label">My survival story</label><textarea className="input min-h-20" value={form.survivalStory ?? ''} onChange={(e) => set('survivalStory', e.target.value || null)} placeholder="How you adapted when your industry changed" /></div>
          <div className="flex gap-2 sm:col-span-2">
            <button className="btn-primary" disabled={save.isPending}>Save profile</button>
            <button type="button" className="btn-secondary" onClick={() => setEditing(false)}>Cancel</button>
          </div>
          <div className="sm:col-span-2"><ErrorNote error={save.error} /></div>
        </form>
      ) : (
        <div className="space-y-3">
          <div className="flex items-start gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[var(--lz-success-fg)] to-[#0b8fb0] text-lg font-bold text-white shadow-md">
              {initials(me.name ?? me.email)}
            </span>
            <div className="min-w-0 space-y-0.5">
              <p className="font-semibold text-ink">{p.headline ?? 'Add a headline'}</p>
              <p className="text-sm text-muted">
                {[p.organisation, p.location, p.yearsExperience !== null ? `${p.yearsExperience} years` : null, p.providerType ? stateLabel(p.providerType) : null].filter(Boolean).join(' · ') || 'Add your details'}
              </p>
              {p.weeklyHours !== null && <p className="text-xs text-subtle">Gives {p.weeklyHours} h a week{p.verified ? ' · Verified practitioner ✓' : ''}</p>}
            </div>
          </div>
          {p.survivalStory && <p className="rounded-lg bg-raised p-3 text-sm italic text-muted">“{p.survivalStory}”</p>}
        </div>
      )}
    </section>
  );
}

// ── Offerings and Company listings (P14, P15) ──────────────────────────────

const FAMILY = {
  offering: {
    title: 'Offerings',
    blurb: 'Training modules, mentoring, workshops and programmes, with what they cost',
    icon: ICONS.gift,
    add: '+ Add offering',
    empty: 'No offerings yet. Start with what helped you survive the change.',
    accent: 'var(--t-3)',
  },
  listing: {
    title: 'Company listings',
    blurb: 'Job opportunities, paid gigs and franchises from your company',
    icon: ICONS.building,
    add: '+ Add listing',
    empty: 'No company listings yet. Share a role, a paid gig or a franchise.',
    accent: 'var(--t-1)',
  },
} as const;

function FamilyPanel({ family, me, offers, loading }: { family: OfferFamily; me: Me; offers: Offer[]; loading: boolean }) {
  const f = FAMILY[family];
  const [adding, setAdding] = useState(false);
  const [thread, setThread] = useState<string | null>(null);
  const qc = useQueryClient();
  const skillNames = useSkillNames(me.profile.industryId);
  const submit = useMutation({ mutationFn: (id: string) => api.transition('offer', id, 'submitted'), onSuccess: () => qc.invalidateQueries({ queryKey: ['my-offers'] }) });

  return (
    <section className="card animate-in relative space-y-4 overflow-hidden pt-5" style={stagger(family === 'offering' ? 0 : 1)}>
      <span className="card-accent" style={{ background: f.accent }} aria-hidden="true" />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl" style={{ background: `color-mix(in srgb, ${f.accent} 15%, transparent)`, color: f.accent }}><Icon d={f.icon} className="h-5 w-5" /></span>
          <div>
            <h2 className="text-lg font-semibold">{f.title} <span className="text-sm font-normal text-subtle">{offers.length}</span></h2>
            <p className="text-xs text-subtle">{f.blurb}</p>
          </div>
        </div>
        <button className={adding ? 'btn-secondary btn-sm' : 'btn-primary btn-sm'} onClick={() => setAdding((v) => !v)}>{adding ? 'Close' : f.add}</button>
      </div>
      {adding && <OfferForm family={family} me={me} onDone={() => setAdding(false)} />}
      <ErrorNote error={submit.error} />
      {loading ? <Loading /> : offers.length === 0 ? <Empty>{f.empty}</Empty> : (
        <ul className="space-y-2">
          {offers.map((o, i) => (
            <li key={o.id} className="animate-in rounded-lg border border-line p-3 transition-colors hover:border-brand-600" style={stagger(i, 40)}>
              <div className="flex flex-wrap items-center gap-3">
                <TypeTile type={o.serviceType} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="overline">{SERVICE_TYPE_LABELS[o.serviceType]}{o.company ? ` · ${o.company}` : ''}</p>
                  <p className="truncate font-semibold text-ink">{o.title}</p>
                </div>
                <StatusBadge status={o.status} />
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                <span className={`rounded-full px-2 py-0.5 font-semibold ${o.costModel === 'free' ? 'lz-success' : o.costModel === 'investment' ? 'lz-new' : 'bg-sun-100 text-sun-700'}`}>
                  {COST_MODEL_LABELS[o.costModel]}{o.costNote ? `: ${o.costNote}` : ''}
                </span>
                {o.capacity !== null && <span className="chip">{o.capacity} {family === 'listing' ? (o.capacity === 1 ? 'opening' : 'openings') : 'seats'}</span>}
                {o.skillIds.slice(0, 3).map((id) => <span key={id} className="chip">{skillNames[id] ?? id}</span>)}
                <span className="ml-auto flex gap-1.5">
                  {nextStates(OFFER_FLOW, o.status, 'provider').includes('submitted') && (
                    <button className="btn-primary btn-sm" disabled={submit.isPending} onClick={() => submit.mutate(o.id)}>Submit to facilitators</button>
                  )}
                  <button className="btn-subtle btn-sm" onClick={() => setThread(thread === o.id ? null : o.id)}>{thread === o.id ? 'Hide thread' : 'Co-design thread'}</button>
                </span>
              </div>
              {thread === o.id && <div className="mt-3"><Thread offer={o} /></div>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function OfferForm({ family, me, onDone }: { family: OfferFamily; me: Me; onDone: () => void }) {
  const qc = useQueryClient();
  const taxonomy = useTaxonomy(me.profile.industryId);
  const types = family === 'offering' ? OFFERING_TYPES : LISTING_TYPES;
  const costs = COST_MODELS_BY_FAMILY[family];
  const [form, setForm] = useState<OfferInput>({
    serviceType: types[0],
    title: '',
    description: '',
    skillIds: [],
    mode: 'online',
    capacity: family === 'offering' ? 20 : 1,
    availability: '',
    costModel: costs[0],
    costNote: '',
    company: family === 'listing' ? me.profile.organisation ?? '' : null,
  });
  const save = useMutation({ mutationFn: () => api.createOffer(form), onSuccess: () => (qc.invalidateQueries({ queryKey: ['my-offers'] }), onDone()) });
  const set = <K extends keyof OfferInput>(k: K, v: OfferInput[K]) => setForm((f) => ({ ...f, [k]: v }));
  const pickType = (t: OfferInput['serviceType']) =>
    setForm((f) => ({ ...f, serviceType: t, costModel: t === 'franchise' ? 'investment' : t === 'freelance_project' ? 'paid_gig' : t === 'job_opening' ? 'salaried' : f.costModel }));

  return (
    <form className="space-y-3 rounded-lg bg-raised p-4" onSubmit={(e) => (e.preventDefault(), save.mutate())}>
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label className="label">Type</label>
          <select className="input" value={form.serviceType} onChange={(e) => pickType(e.target.value as OfferInput['serviceType'])}>
            {types.map((t) => <option key={t} value={t}>{SERVICE_TYPE_LABELS[t]}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Mode</label>
          <select className="input" value={form.mode} onChange={(e) => set('mode', e.target.value as OfferInput['mode'])}>
            {MODES.map((m) => <option key={m} value={m}>{stateLabel(m)}</option>)}
          </select>
        </div>
        <div>
          <label className="label">{family === 'listing' ? 'Openings' : 'Seats'}</label>
          <input type="number" min={1} className="input" value={form.capacity ?? ''} onChange={(e) => set('capacity', e.target.value ? Number(e.target.value) : null)} />
        </div>
      </div>
      {family === 'listing' && (
        <div><label className="label">Company</label><input className="input" value={form.company ?? ''} onChange={(e) => set('company', e.target.value || null)} placeholder="Who is hiring or franchising" /></div>
      )}
      <div>
        <label className="label">Title</label>
        <input className="input" required minLength={5} value={form.title} onChange={(e) => set('title', e.target.value)} placeholder={family === 'listing' ? 'e.g. QA Engineer (automation) x2' : 'e.g. Playwright for manual testers'} />
      </div>
      <div>
        <label className="label">{family === 'listing' ? 'Role, scope or franchise terms' : 'Training modules and what people will learn'}</label>
        <textarea className="input min-h-24" required minLength={20} value={form.description} onChange={(e) => set('description', e.target.value)} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label">{family === 'listing' ? 'Pay or investment' : 'Cost'}</label>
          <select className="input" value={form.costModel} onChange={(e) => set('costModel', e.target.value as OfferInput['costModel'])}>
            {costs.map((c) => <option key={c} value={c}>{COST_MODEL_LABELS[c]}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Amount or terms</label>
          <input className="input" value={form.costNote ?? ''} onChange={(e) => set('costNote', e.target.value || null)} placeholder={form.costModel === 'investment' ? 'e.g. INR 12 lakh setup' : form.costModel === 'free' ? 'e.g. Free for Bridge job seekers' : 'e.g. INR 45,000'} />
        </div>
      </div>
      <div>
        <label className="label">Availability</label>
        <input className="input" value={form.availability ?? ''} onChange={(e) => set('availability', e.target.value)} placeholder="e.g. Saturdays 10-1, or Pune hybrid" />
      </div>
      <div>
        <span className="label">Skills</span>
        <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto rounded-[3px] border border-line bg-card p-2">
          {taxonomy.data?.skills.map((s) => {
            const on = form.skillIds?.includes(s.id);
            return (
              <button type="button" key={s.id} onClick={() => set('skillIds', on ? form.skillIds!.filter((x) => x !== s.id) : [...(form.skillIds ?? []), s.id])} className={`rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors ${on ? 'bg-primary text-on-primary' : 'bg-raised text-muted hover:text-ink'}`}>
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
        <div key={c.id} className="rounded-[3px] bg-card p-3 text-sm">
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

/**
 * P16 (ADR-036): my services stay open. Decide applications, then form the next batch from the people waiting, or add
 * them to a batch that is planned or running.
 */
function ApplicationsAndQueue({ running }: { running: Delivery[] }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['batch-queue'], queryFn: api.batchQueue });
  const [open, setOpen] = useState<string | null>(null);
  const move = useMutation({
    mutationFn: ({ id, to }: { id: string; to: string }) => api.transition('enrollment', id, to),
    onSuccess: () => (qc.invalidateQueries({ queryKey: ['batch-queue'] }), qc.invalidateQueries({ queryKey: ['my-services'] })),
  });
  const all = q.data?.enrollments ?? [];
  const toDecide = all.filter((e) => e.status === 'applied' || e.status === 'waitlisted');
  const waiting = new Map<string, Enrollment[]>();
  for (const e of all.filter((x) => x.status === 'accepted')) waiting.set(e.serviceId, [...(waiting.get(e.serviceId) ?? []), e]);
  if (q.isLoading || all.length === 0) return null;
  return (
    <section className="space-y-3">
      <h2 className="flex items-center gap-2 border-b border-line pb-2 text-xl font-semibold"><Icon d={ICONS.users} className="h-5 w-5 text-brand-700" /> Applications and next batch</h2>
      <p className="text-sm text-muted">Your services stay open. Accept people as they apply; when enough are waiting, form the next batch (or add them to one that is planned or running).</p>
      <ErrorNote error={move.error} />
      {toDecide.length > 0 && (
        <div className="card divide-y divide-line p-0">
          <p className="overline px-5 py-2">To decide</p>
          {toDecide.map((e) => (
            <div key={e.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
              <span className="min-w-0 flex-1 text-sm"><span className="font-medium">{e.seekerName}</span> <span className="text-muted">· {e.serviceTitle}</span></span>
              <StatusBadge status={e.status} />
              {nextStates(ENROLLMENT_FLOW, e.status, 'provider').map((to) => (
                <button key={to} className={to === 'rejected' ? 'btn-secondary btn-sm' : 'btn-primary btn-sm'} disabled={move.isPending} onClick={() => move.mutate({ id: e.id, to })}>
                  {to === 'accepted' ? 'Accept' : to === 'rejected' ? 'Decline' : stateLabel(to)}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
      {[...waiting.entries()].map(([serviceId, people]) => {
        const first = people[0]!;
        const kind = deliveryKindFor(first.serviceType);
        const existing = running.filter((d) => d.serviceId === serviceId && (d.status === 'planned' || d.status === 'in_progress'));
        return (
          <div key={serviceId} className="card">
            <div className="flex flex-wrap items-center gap-3">
              <TypeTile type={first.serviceType} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-ink">{first.serviceTitle}</p>
                <p className="text-xs text-muted">{people.length} waiting: {people.map((e) => e.seekerName).join(', ')}</p>
              </div>
              <button className="btn-primary btn-sm" onClick={() => setOpen(open === serviceId ? null : serviceId)}>
                {open === serviceId ? 'Close' : kind === 'batch' ? 'Form a batch' : 'Form a project'}
              </button>
            </div>
            {open === serviceId && <BatchForm serviceId={serviceId} serviceTitle={first.serviceTitle} kind={kind} candidates={people} existing={existing} onDone={() => setOpen(null)} />}
          </div>
        );
      })}
    </section>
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
      <h2 className="border-b border-line pb-2 text-xl font-semibold">Services built from my offers</h2>
      <ErrorNote error={move.error} />
      <div className="card divide-y divide-line p-0">
        {services.map((s) => (
          <div key={s.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
            <TypeTile type={s.serviceType} size="sm" />
            <Link to={`/services/${s.id}`} className="min-w-0 flex-1 font-medium hover:text-brand-700">{s.title}</Link>
            <span className="text-xs text-muted">{s.queued} waiting for a batch</span>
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
