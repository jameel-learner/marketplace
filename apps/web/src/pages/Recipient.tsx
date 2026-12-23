/**
 * Recipient page (flowchart: "I am a recipient · Need something"): personal details,
 * portfolio (S16), short-term and long-term needs (S17), explained matches (S6), the
 * batches and projects facilitators placed me in (A19), my services (S7) and outcomes (S13).
 * @feature S2 S6 S7 S8 S13 S16 S17
 */
import { useState } from 'react';
import { Link } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ENROLLMENT_FLOW,
  GOAL_TYPE_LABELS,
  GOAL_TYPES,
  LEVELS,
  MODE_PREFERENCES,
  NEED_HORIZON_LABELS,
  OUTCOME_KINDS,
  PORTFOLIO_KINDS,
  PORTFOLIO_KIND_LABELS,
  ROLE_LABELS,
  SCHEDULES,
  SEEKER_STATUSES,
  SERVICE_TYPE_LABELS,
  URGENCY,
  nextStates,
  stateLabel,
  type Me,
  type NeedHorizon,
  type PortfolioItemInput,
  type ProfileInput,
  type SeekerNeed,
  type SeekerNeedInput,
} from '@bridge/shared';
import { api, profileInput, useMe, useMyDeliveries, useSkillNames, useTaxonomy } from '../api';
import { DeliveryCard } from '../components/Delivery';
import { Empty, ErrorNote, ICONS, Icon, Loading, PageHeader, ScoreRing, StatusBadge, TypeTile, initials, typeHue } from '../components/ui';
import { stagger, trackSpotlight } from '../lib/motion';

const SECTIONS = [
  ['details', 'Personal details'],
  ['portfolio', 'Portfolio'],
  ['needs', 'Needs'],
  ['matches', 'Matches'],
  ['batches', 'Batches & projects'],
  ['services', 'My services'],
  ['outcomes', 'Outcomes'],
] as const;

export function RecipientPage() {
  const { data: me, isLoading } = useMe();
  const journey = useQuery({ queryKey: ['journey'], queryFn: api.journey, enabled: !!me });
  if (isLoading || journey.isLoading) return <Loading />;
  if (!me) return <p>Please <Link className="text-brand-700" to="/login?as=recipient">sign in</Link>.</p>;
  if (!me.roles.includes('seeker')) {
    return <Empty>This page is for job seekers and learners. Your account is set up as a {me.roles.map((r) => ROLE_LABELS[r]).join(' and ')}.</Empty>;
  }
  const needs = journey.data?.needs ?? { short: null, long: null };

  return (
    <div className="space-y-8">
      <PageHeader
        crumbs={[{ label: 'Job seeker page' }]}
        title={<span className="flex items-center gap-3"><RoleChip tone="recipient" />{me.name ?? me.email}</span>}
        byline="I need help. Keep your details, portfolio and needs current. Facilitators match you with opportunity providers and place you in a batch or project."
      />
      <nav className="-mt-4 flex flex-wrap gap-1.5" aria-label="On this page">
        {SECTIONS.map(([id, label]) => (
          <a key={id} href={`#${id}`} className="rounded-full border border-line bg-card px-3 py-1 text-xs font-medium text-muted transition-colors hover:border-brand-600 hover:text-brand-700">{label}</a>
        ))}
      </nav>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.3fr]">
        <PersonalDetails me={me} />
        <Portfolio />
      </div>

      <section id="needs" className="scroll-mt-20 space-y-3">
        <h2 className="flex items-center gap-2 border-b border-line pb-2 text-xl font-semibold"><Icon d={ICONS.route} className="h-5 w-5 text-brand-700" /> My needs</h2>
        <div className="grid gap-4 md:grid-cols-2">
          {(['short', 'long'] as const).map((h) => <NeedPanel key={h} horizon={h} need={needs[h]} industryId={me.profile.industryId} />)}
        </div>
      </section>

      <Matches enabled={!!(needs.short || needs.long)} />
      <MyDeliveries />
      <EnrollmentsSection />
      <OutcomesSection />
    </div>
  );
}

export function RoleChip({ tone }: { tone: 'donor' | 'recipient' | 'facilitator' }) {
  const cfg = {
    donor: { label: 'Opportunity provider', icon: ICONS.gift, cls: 'lz-success' },
    recipient: { label: 'Job seeker', icon: ICONS.hand, cls: 'lz-removed' },
    facilitator: { label: 'Facilitator', icon: ICONS.coordinate, cls: 'lz-inprogress' },
  }[tone];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide ${cfg.cls}`}>
      <Icon d={cfg.icon} className="h-3.5 w-3.5" />{cfg.label}
    </span>
  );
}

// ── Personal details ────────────────────────────────────────────────────────

function PersonalDetails({ me }: { me: Me }) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<ProfileInput>(() => profileInput(me));
  const save = useMutation({
    mutationFn: () => api.updateProfile(form),
    onSuccess: (r) => (qc.setQueryData(['me'], r.me), setEditing(false)),
  });
  const set = <K extends keyof ProfileInput>(k: K, v: ProfileInput[K]) => setForm((f) => ({ ...f, [k]: v }));
  const p = me.profile;

  return (
    <section id="details" className="card animate-in scroll-mt-20 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-semibold"><Icon d={ICONS.user} className="h-5 w-5 text-brand-700" /> Personal details</h2>
        {!editing && <button className="btn-secondary btn-sm" onClick={() => (setForm(profileInput(me)), setEditing(true))}>Edit</button>}
      </div>
      {editing ? (
        <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => (e.preventDefault(), save.mutate())}>
          <div className="sm:col-span-2"><label className="label">Name</label><input className="input" required minLength={2} value={form.name ?? ''} onChange={(e) => set('name', e.target.value)} /></div>
          <div className="sm:col-span-2"><label className="label">Headline</label><input className="input" value={form.headline ?? ''} onChange={(e) => set('headline', e.target.value || null)} placeholder="e.g. Manual QA Lead" /></div>
          <div><label className="label">Location</label><input className="input" value={form.location ?? ''} onChange={(e) => set('location', e.target.value || null)} /></div>
          <div><label className="label">Years of experience</label><input type="number" min={0} max={60} className="input" value={form.yearsExperience ?? ''} onChange={(e) => set('yearsExperience', e.target.value ? Number(e.target.value) : null)} /></div>
          <div>
            <label className="label">Current situation</label>
            <select className="input" value={form.currentStatus ?? ''} onChange={(e) => set('currentStatus', (e.target.value || null) as ProfileInput['currentStatus'])}>
              <option value="">Prefer not to say</option>
              {SEEKER_STATUSES.map((s) => <option key={s} value={s}>{stateLabel(s)}</option>)}
            </select>
          </div>
          <div><label className="label">Hours a week for Bridge</label><input type="number" min={0} max={60} className="input" value={form.weeklyHours ?? ''} onChange={(e) => set('weeklyHours', e.target.value ? Number(e.target.value) : null)} /></div>
          <div className="flex gap-2 sm:col-span-2">
            <button className="btn-primary" disabled={save.isPending}>Save details</button>
            <button type="button" className="btn-secondary" onClick={() => setEditing(false)}>Cancel</button>
          </div>
          <div className="sm:col-span-2"><ErrorNote error={save.error} /></div>
        </form>
      ) : (
        <div className="flex items-start gap-4">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[var(--lz-removed-fg)] to-sunset-500 text-lg font-bold text-white shadow-md">
            {initials(me.name ?? me.email)}
          </span>
          <dl className="grid flex-1 grid-cols-2 gap-x-4 gap-y-2 text-sm">
            <Detail label="Headline" value={p.headline} wide />
            <Detail label="Location" value={p.location} />
            <Detail label="Experience" value={p.yearsExperience !== null ? `${p.yearsExperience} years` : null} />
            <Detail label="Situation" value={p.currentStatus ? stateLabel(p.currentStatus) : 'Not shared'} />
            <Detail label="Time for Bridge" value={p.weeklyHours !== null ? `${p.weeklyHours} h a week` : null} />
            <Detail label="Email" value={me.email} wide />
          </dl>
        </div>
      )}
    </section>
  );
}

function Detail({ label, value, wide }: { label: string; value: string | null; wide?: boolean }) {
  return (
    <div className={wide ? 'col-span-2' : ''}>
      <dt className="text-[11px] font-semibold uppercase tracking-wide text-subtle">{label}</dt>
      <dd className="truncate text-ink">{value || '—'}</dd>
    </div>
  );
}

// ── Portfolio (S16) ─────────────────────────────────────────────────────────

const KIND_ICON: Record<(typeof PORTFOLIO_KINDS)[number], string> = {
  project: ICONS.folder,
  certificate: ICONS.check,
  work: ICONS.briefcase,
  publication: ICONS.layers,
  link: ICONS.globe,
};

function Portfolio() {
  const qc = useQueryClient();
  const items = useQuery({ queryKey: ['portfolio'], queryFn: api.portfolio });
  const [adding, setAdding] = useState(false);
  const empty: PortfolioItemInput = { kind: 'project', title: '', url: null, description: null };
  const [form, setForm] = useState<PortfolioItemInput>(empty);
  const add = useMutation({
    mutationFn: () => api.addPortfolioItem(form),
    onSuccess: () => (setForm(empty), setAdding(false), qc.invalidateQueries({ queryKey: ['portfolio'] })),
  });
  const remove = useMutation({ mutationFn: api.removePortfolioItem, onSuccess: () => qc.invalidateQueries({ queryKey: ['portfolio'] }) });
  const list = items.data?.items ?? [];

  return (
    <section id="portfolio" className="card animate-in scroll-mt-20 space-y-4" style={stagger(1)}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-semibold"><Icon d={ICONS.folder} className="h-5 w-5 text-brand-700" /> Portfolio <span className="text-sm font-normal text-subtle">{list.length}</span></h2>
        <button className="btn-secondary btn-sm" onClick={() => setAdding((v) => !v)}>{adding ? 'Close' : '+ Add'}</button>
      </div>
      {adding && (
        <form className="grid gap-2 rounded-lg bg-raised p-3 sm:grid-cols-[9rem_1fr]" onSubmit={(e) => (e.preventDefault(), add.mutate())}>
          <select className="input" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as PortfolioItemInput['kind'] })}>
            {PORTFOLIO_KINDS.map((k) => <option key={k} value={k}>{PORTFOLIO_KIND_LABELS[k]}</option>)}
          </select>
          <input className="input" required minLength={2} placeholder="Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <input className="input sm:col-span-2" type="url" placeholder="Link (optional), https://…" value={form.url ?? ''} onChange={(e) => setForm({ ...form, url: e.target.value || null })} />
          <input className="input sm:col-span-2" placeholder="One line about it (optional)" value={form.description ?? ''} onChange={(e) => setForm({ ...form, description: e.target.value || null })} />
          <button className="btn-primary sm:col-span-2" disabled={add.isPending}>Add to portfolio</button>
          <div className="sm:col-span-2"><ErrorNote error={add.error} /></div>
        </form>
      )}
      {items.isLoading ? <Loading /> : list.length === 0 ? (
        <Empty>Add projects, certificates and work samples. Opportunity providers see them when they review a shortlist.</Empty>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {list.map((it, i) => (
            <li key={it.id} className="group animate-in flex gap-3 rounded-lg border border-line p-3 transition-colors hover:border-brand-600" style={stagger(i, 40)}>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-brand-50 text-brand-700"><Icon d={KIND_ICON[it.kind]} /></span>
              <div className="min-w-0 flex-1">
                <p className="overline">{PORTFOLIO_KIND_LABELS[it.kind]}</p>
                {it.url ? (
                  <a href={it.url} target="_blank" rel="noreferrer noopener" className="block truncate text-sm font-semibold text-ink hover:text-brand-700 hover:underline">{it.title} ↗</a>
                ) : (
                  <p className="truncate text-sm font-semibold text-ink">{it.title}</p>
                )}
                {it.description && <p className="line-clamp-2 text-xs text-muted">{it.description}</p>}
              </div>
              <button
                className="self-start rounded p-1 text-subtle opacity-0 transition-opacity hover:bg-hover hover:text-[var(--lz-removed-fg)] group-hover:opacity-100 focus:opacity-100"
                aria-label={`Remove ${it.title}`}
                disabled={remove.isPending}
                onClick={() => remove.mutate(it.id)}
              >
                <Icon d={ICONS.trash} className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <ErrorNote error={remove.error} />
    </section>
  );
}

// ── Needs: short term and long term (S17) ───────────────────────────────────

const HORIZON_COPY: Record<NeedHorizon, { blurb: string; empty: string }> = {
  short: { blurb: 'What would help in the next few weeks or months', empty: 'Income soon, an interview, a first gig?' },
  long: { blurb: 'Where you want to be in a year or two', empty: 'A new domain, a senior role, your own business?' },
};

function NeedPanel({ horizon, need, industryId }: { horizon: NeedHorizon; need: SeekerNeed | null; industryId: string | null }) {
  const [editing, setEditing] = useState(false);
  const skillNames = useSkillNames(industryId);
  const accent = horizon === 'short' ? 'var(--c-brand-700)' : 'var(--c-sun-700)';

  return (
    <div className="card animate-in relative space-y-3 overflow-hidden pt-5" style={stagger(horizon === 'short' ? 0 : 1)}>
      <span className="card-accent" style={{ background: accent }} aria-hidden="true" />
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="overline" style={{ color: accent }}>{NEED_HORIZON_LABELS[horizon]}</p>
          <p className="text-xs text-subtle">{HORIZON_COPY[horizon].blurb}</p>
        </div>
        {need && !editing && <button className="btn-secondary btn-sm" onClick={() => setEditing(true)}>Update</button>}
      </div>
      {editing || !need ? (
        need || editing ? (
          <IntakeForm horizon={horizon} industryId={industryId} initial={need} onDone={() => setEditing(false)} />
        ) : (
          <div className="space-y-3 rounded-lg border border-dashed border-line p-4 text-center">
            <p className="text-sm text-muted">{HORIZON_COPY[horizon].empty}</p>
            <button className="btn-primary btn-sm" onClick={() => setEditing(true)}>Add a {NEED_HORIZON_LABELS[horizon].toLowerCase()} need</button>
          </div>
        )
      ) : (
        <div className="space-y-2">
          <p className="text-lg font-semibold text-ink">{GOAL_TYPE_LABELS[need.goalType]}</p>
          <div className="flex flex-wrap gap-1.5">{need.targetSkillIds.map((id) => <span key={id} className="chip">{skillNames[id] ?? id}</span>)}</div>
          <p className="text-sm text-muted">Urgency {need.urgency} · {stateLabel(need.preferredMode)} · {need.availability.map(stateLabel).join(', ')} · {stateLabel(need.level)}</p>
          {need.notes && <p className="border-l-2 border-line pl-2 text-sm italic text-muted">“{need.notes}”</p>}
        </div>
      )}
    </div>
  );
}

function IntakeForm({ horizon, industryId, initial, onDone }: { horizon: NeedHorizon; industryId: string | null; initial: SeekerNeed | null; onDone: () => void }) {
  const qc = useQueryClient();
  const taxonomy = useTaxonomy(industryId);
  const [form, setForm] = useState<SeekerNeedInput>(() => ({
    horizon,
    goalType: initial?.goalType ?? (horizon === 'short' ? 'job' : 'switch'),
    targetRoleId: initial?.targetRoleId ?? null,
    targetSkillIds: initial?.targetSkillIds ?? [],
    urgency: initial?.urgency ?? (horizon === 'short' ? 'medium' : 'low'),
    preferredMode: initial?.preferredMode ?? 'any',
    availability: initial?.availability ?? ['flexible'],
    level: initial?.level ?? 'intermediate',
    notes: initial?.notes ?? null,
  }));
  const save = useMutation({
    mutationFn: () => api.saveNeed(form),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['journey'] });
      qc.invalidateQueries({ queryKey: ['recommendations'] });
      onDone();
    },
  });
  const set = <K extends keyof SeekerNeedInput>(k: K, v: SeekerNeedInput[K]) => setForm((f) => ({ ...f, [k]: v }));
  const toggleIn = <T,>(list: T[] | undefined, v: T) => (list?.includes(v) ? list.filter((x) => x !== v) : [...(list ?? []), v]);
  function pickRole(roleId: string) {
    const role = taxonomy.data?.roleProfiles.find((r) => r.id === roleId);
    setForm((f) => ({ ...f, targetRoleId: roleId || null, targetSkillIds: role ? role.requiredSkillIds : f.targetSkillIds }));
  }

  return (
    <form className="space-y-3" onSubmit={(e) => (e.preventDefault(), save.mutate())}>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label">Goal</label>
          <select className="input" value={form.goalType} onChange={(e) => set('goalType', e.target.value as SeekerNeedInput['goalType'])}>
            {GOAL_TYPES.map((g) => <option key={g} value={g}>{GOAL_TYPE_LABELS[g]}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Target role</label>
          <select className="input" value={form.targetRoleId ?? ''} onChange={(e) => pickRole(e.target.value)}>
            <option value="">Not sure yet</option>
            {taxonomy.data?.roleProfiles.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}
          </select>
        </div>
        <div>
          <label className="label">How urgent is it?</label>
          <select className="input" value={form.urgency} onChange={(e) => set('urgency', e.target.value as SeekerNeedInput['urgency'])}>
            {URGENCY.map((u) => <option key={u} value={u}>{stateLabel(u)}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Your level</label>
          <select className="input" value={form.level} onChange={(e) => set('level', e.target.value as SeekerNeedInput['level'])}>
            {LEVELS.map((l) => <option key={l} value={l}>{stateLabel(l)}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Preferred mode</label>
          <select className="input" value={form.preferredMode} onChange={(e) => set('preferredMode', e.target.value as SeekerNeedInput['preferredMode'])}>
            {MODE_PREFERENCES.map((m) => <option key={m} value={m}>{stateLabel(m)}</option>)}
          </select>
        </div>
        <div>
          <span className="label">When are you available?</span>
          <div className="flex flex-wrap gap-x-3 gap-y-1">
            {SCHEDULES.map((s) => (
              <label key={s} className="flex items-center gap-1.5 text-sm">
                <input type="checkbox" checked={form.availability.includes(s)} onChange={() => set('availability', toggleIn(form.availability, s))} />
                {stateLabel(s)}
              </label>
            ))}
          </div>
        </div>
      </div>
      <div>
        <span className="label">Skills you want to gain</span>
        <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto rounded-[3px] border border-line p-2">
          {taxonomy.data?.skills.map((s) => {
            const on = form.targetSkillIds?.includes(s.id);
            return (
              <button type="button" key={s.id} onClick={() => set('targetSkillIds', toggleIn(form.targetSkillIds, s.id))} className={`rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors ${on ? 'bg-primary text-on-primary' : 'bg-raised text-muted hover:text-ink'}`}>
                {s.name}{s.trend === 'emerging' ? ' ↑' : ''}
              </button>
            );
          })}
        </div>
      </div>
      <input className="input" placeholder="Anything your facilitator should know (optional)" value={form.notes ?? ''} onChange={(e) => set('notes', e.target.value || null)} />
      <div className="flex gap-2">
        <button className="btn-primary" disabled={save.isPending || form.availability.length === 0}>Save {NEED_HORIZON_LABELS[horizon].toLowerCase()} need</button>
        {initial && <button type="button" className="btn-secondary" onClick={onDone}>Cancel</button>}
      </div>
      <ErrorNote error={save.error} />
    </form>
  );
}

// ── Matches, batches and projects, services, outcomes ───────────────────────

function Matches({ enabled }: { enabled: boolean }) {
  const recs = useQuery({ queryKey: ['recommendations'], queryFn: api.recommendations, enabled });
  return (
    <section id="matches" className="scroll-mt-20 space-y-3">
      <h2 className="flex items-center gap-2 border-b border-line pb-2 text-xl font-semibold"><Icon d={ICONS.spark} className="h-5 w-5 text-sun-700" /> Matched for your needs</h2>
      {!enabled ? (
        <Empty>Add a need above and Bridge ranks providers' offerings and listings for you.</Empty>
      ) : recs.isLoading ? (
        <Loading variant="cards" count={4} />
      ) : recs.data?.matches.length ? (
        <div className="grid gap-3 md:grid-cols-2">
          {recs.data.matches.slice(0, 6).map((m, i) => (
            <Link key={m.serviceId} to={`/services/${m.serviceId}`} onMouseMove={trackSpotlight} style={stagger(i, 70)} className="card card-interactive animate-in group flex gap-4 pt-5">
              <span className="card-accent" style={{ background: typeHue(m.serviceType) }} aria-hidden="true" />
              <ScoreRing score={m.score} />
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <TypeTile type={m.serviceType} size="sm" />
                  <span className="overline">{SERVICE_TYPE_LABELS[m.serviceType]}</span>
                  {m.horizon && <span className={`ml-auto rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${m.horizon === 'short' ? 'lz-inprogress' : 'lz-moved'}`}>{NEED_HORIZON_LABELS[m.horizon]}</span>}
                </div>
                <p className="font-semibold text-ink group-hover:text-brand-700">{m.title}</p>
                <ul className="space-y-0.5 text-sm text-muted">
                  {m.reasons.slice(0, 3).map((r) => <li key={r} className="flex gap-1.5"><span className="text-[var(--lz-success-fg)]" aria-hidden="true">✓</span>{r}</li>)}
                </ul>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <Empty>No matches yet. Your facilitator has been notified of your needs.</Empty>
      )}
    </section>
  );
}

function MyDeliveries() {
  const q = useMyDeliveries();
  const list = (q.data?.deliveries ?? []).filter((d) => d.members === null);
  return (
    <section id="batches" className="scroll-mt-20 space-y-3">
      <h2 className="flex items-center gap-2 border-b border-line pb-2 text-xl font-semibold"><Icon d={ICONS.calendar} className="h-5 w-5 text-brand-700" /> My batches & projects</h2>
      {q.isLoading ? <Loading /> : list.length === 0 ? (
        <Empty>Once a facilitator finalizes your match, your training batch or project appears here with its timeline.</Empty>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">{list.map((d, i) => <DeliveryCard key={d.id} delivery={d} actor="seeker" index={i} />)}</div>
      )}
    </section>
  );
}

function EnrollmentsSection() {
  const qc = useQueryClient();
  const journey = useQuery({ queryKey: ['journey'], queryFn: api.journey });
  const act = useMutation({
    mutationFn: async ({ id, serviceId, to }: { id: string; serviceId: string; to: string }) =>
      to === 'applied' ? api.enroll(serviceId) : api.transition('enrollment', id, to),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['journey'] }),
  });
  const list = journey.data?.enrollments ?? [];
  return (
    <section id="services" className="scroll-mt-20 space-y-3">
      <h2 className="border-b border-line pb-2 text-xl font-semibold">My services</h2>
      <ErrorNote error={act.error} />
      {list.length === 0 ? (
        <Empty>Nothing yet. Enroll in a matched service to get started.</Empty>
      ) : (
        <div className="card divide-y divide-line p-0">
          {list.map((e) => (
            <div key={e.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
              <TypeTile type={e.serviceType} size="sm" />
              <div className="min-w-0 flex-1">
                <Link to={`/services/${e.serviceId}`} className="font-medium hover:text-brand-700">{e.serviceTitle}</Link>
                {e.adminNote && <p className="text-sm text-muted">Facilitator: {e.adminNote}</p>}
              </div>
              {e.deliveryId && <a href="#batches" className="chip hover:text-brand-700">Finalized ✓</a>}
              <StatusBadge status={e.status} />
              {nextStates(ENROLLMENT_FLOW, e.status, 'seeker').map((to) => (
                <button key={to} className={to === 'dropped' ? 'btn-secondary btn-sm' : 'btn-primary btn-sm'} disabled={act.isPending} onClick={() => act.mutate({ id: e.id, serviceId: e.serviceId, to })}>
                  {to === 'applied' ? 'Apply' : to === 'dropped' ? 'Drop out' : stateLabel(to)}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function OutcomesSection() {
  const qc = useQueryClient();
  const journey = useQuery({ queryKey: ['journey'], queryFn: api.journey });
  const [kind, setKind] = useState<(typeof OUTCOME_KINDS)[number]>('hired');
  const [detail, setDetail] = useState('');
  const report = useMutation({
    mutationFn: () => api.reportOutcome({ kind, detail: detail || null }),
    onSuccess: () => (setDetail(''), qc.invalidateQueries({ queryKey: ['journey'] })),
  });
  const outcomes = journey.data?.outcomes ?? [];
  return (
    <section id="outcomes" className="scroll-mt-20 space-y-3">
      <h2 className="border-b border-line pb-2 text-xl font-semibold">Outcomes</h2>
      {outcomes.length > 0 && (
        <div className="card divide-y divide-line p-0">
          {outcomes.map((o) => (
            <div key={o.id} className="flex items-center gap-3 px-5 py-3">
              <span className="flex-1 text-sm"><span className="font-medium">{stateLabel(o.kind)}</span>{o.detail ? `: ${o.detail}` : ''}{o.amount ? ` (INR ${o.amount.toLocaleString('en-IN')})` : ''}</span>
              <StatusBadge status={o.status} />
            </div>
          ))}
        </div>
      )}
      <form className="card flex flex-wrap items-end gap-3" onSubmit={(e) => (e.preventDefault(), report.mutate())}>
        <div>
          <label className="label">Report a win</label>
          <select className="input" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
            {OUTCOME_KINDS.map((k) => <option key={k} value={k}>{stateLabel(k)}</option>)}
          </select>
        </div>
        <input className="input min-w-48 flex-1" placeholder="e.g. SDET at a product company" value={detail} onChange={(e) => setDetail(e.target.value)} />
        <button className="btn-primary" disabled={report.isPending}>Report</button>
        <ErrorNote error={report.error} />
      </form>
    </section>
  );
}
