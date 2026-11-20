/** S8 My Journey: intake (S2), recommendations (S6), enrollments (S7/FL3), outcomes (S13). */
import { useState } from 'react';
import { Link } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ENROLLMENT_FLOW,
  GOAL_TYPE_LABELS,
  GOAL_TYPES,
  LEVELS,
  MODE_PREFERENCES,
  OUTCOME_KINDS,
  SCHEDULES,
  SERVICE_TYPE_LABELS,
  URGENCY,
  nextStates,
  stateLabel,
  type SeekerNeedInput,
} from '@bridge/shared';
import { api, useMe, useSkillNames, useTaxonomy } from '../api';
import { Empty, ErrorNote, ICONS, Icon, Loading, PageHeader, ScoreRing, StatusBadge, TypeTile, typeHue } from '../components/ui';
import { stagger, trackSpotlight } from '../lib/motion';

export function JourneyPage() {
  const { data: me, isLoading } = useMe();
  const journey = useQuery({ queryKey: ['journey'], queryFn: api.journey, enabled: !!me });
  const recs = useQuery({ queryKey: ['recommendations'], queryFn: api.recommendations, enabled: !!journey.data?.need });
  const [editing, setEditing] = useState(false);
  const skillNames = useSkillNames(me?.profile.industryId);

  if (isLoading || journey.isLoading) return <Loading />;
  if (!me) return <p>Please <Link className="text-brand-700" to="/login">sign in</Link>.</p>;
  if (!me.roles.includes('seeker')) return <Empty>Your account does not have the seeker role.</Empty>;
  const need = journey.data?.need ?? null;

  return (
    <div className="space-y-8">
      <PageHeader crumbs={[{ label: 'My journey' }]} title="My journey" byline={`${me.name ?? me.email} · your plan, your applications and what comes next`} />

      {!need || editing ? (
        <IntakeForm industryId={me.profile.industryId} onDone={() => setEditing(false)} />
      ) : (
        <section className="card animate-in relative flex flex-wrap items-start justify-between gap-4 overflow-hidden border-brand-100 bg-gradient-to-br from-brand-50 to-card">
          <span className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-sun-400/20 blur-2xl" aria-hidden="true" />
          <div className="relative space-y-1">
            <p className="flex items-center gap-1.5 text-sm font-semibold uppercase tracking-wide text-brand-700"><Icon d={ICONS.route} /> My goal</p>
            <p className="text-lg font-semibold">{GOAL_TYPE_LABELS[need.goalType]}</p>
            <div className="flex flex-wrap gap-1.5">
              {need.targetSkillIds.map((id) => <span key={id} className="chip">{skillNames[id] ?? id}</span>)}
            </div>
            <p className="text-sm text-muted">Urgency: {need.urgency} · {stateLabel(need.preferredMode)} · {need.availability.map(stateLabel).join(', ')}</p>
          </div>
          <button className="btn-secondary btn-sm" onClick={() => setEditing(true)}>Update my goal</button>
        </section>
      )}

      {need && (
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 border-b border-line pb-2 text-xl font-semibold"><Icon d={ICONS.spark} className="h-5 w-5 text-sun-700" /> Recommended for you</h2>
          {recs.isLoading ? (
            <Loading variant="cards" count={4} />
          ) : recs.data?.matches.length ? (
            <div className="grid gap-3 md:grid-cols-2">
              {recs.data.matches.slice(0, 6).map((m, i) => (
                <Link key={m.serviceId} to={`/services/${m.serviceId}`} onMouseMove={trackSpotlight} style={stagger(i, 70)} className="card card-interactive animate-in group flex gap-4 pt-5">
                  <span className="card-accent" style={{ background: typeHue(m.serviceType) }} aria-hidden="true" />
                  <ScoreRing score={m.score} />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-center gap-2"><TypeTile type={m.serviceType} size="sm" /><span className="overline">{SERVICE_TYPE_LABELS[m.serviceType]}</span></div>
                    <p className="font-semibold text-ink group-hover:text-brand-700">{m.title}</p>
                    <ul className="space-y-0.5 text-sm text-muted">
                      {m.reasons.slice(0, 3).map((r) => <li key={r} className="flex gap-1.5"><span className="text-[var(--lz-success-fg)]" aria-hidden="true">✓</span>{r}</li>)}
                    </ul>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <Empty>No matches yet. Your coordinator has been notified of your goal.</Empty>
          )}
        </section>
      )}

      <EnrollmentsSection />
      <OutcomesSection />
    </div>
  );
}

function IntakeForm({ industryId, onDone }: { industryId: string | null; onDone: () => void }) {
  const qc = useQueryClient();
  const taxonomy = useTaxonomy(industryId);
  const [form, setForm] = useState<SeekerNeedInput>({
    goalType: 'job',
    targetRoleId: null,
    targetSkillIds: [],
    urgency: 'medium',
    preferredMode: 'any',
    availability: ['flexible'],
    level: 'intermediate',
  });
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
    <form className="card space-y-4" onSubmit={(e) => (e.preventDefault(), save.mutate())}>
      <h2 className="text-xl font-semibold border-b border-line pb-2">Where do you want to go?</h2>
      <div className="grid gap-4 md:grid-cols-2">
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
          <div className="flex flex-wrap gap-2">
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
        <div className="flex max-h-40 flex-wrap gap-2 overflow-y-auto rounded-[3px] border border-line p-3">
          {taxonomy.data?.skills.map((s) => {
            const on = form.targetSkillIds?.includes(s.id);
            return (
              <button type="button" key={s.id} onClick={() => set('targetSkillIds', toggleIn(form.targetSkillIds, s.id))} className={`rounded-full px-2.5 py-1 text-xs font-medium ${on ? 'bg-primary text-on-primary' : 'bg-raised text-muted'}`}>
                {s.name}{s.trend === 'emerging' ? ' ↑' : ''}
              </button>
            );
          })}
        </div>
      </div>
      <button className="btn-primary" disabled={save.isPending || form.availability.length === 0}>Save and see matches</button>
      <ErrorNote error={save.error} />
    </form>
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
    <section className="space-y-3">
      <h2 className="text-xl font-semibold border-b border-line pb-2">My services</h2>
      <ErrorNote error={act.error} />
      {list.length === 0 ? (
        <Empty>Nothing yet. Enroll in a recommended service to get started.</Empty>
      ) : (
        <div className="card divide-y divide-line p-0">
          {list.map((e) => (
            <div key={e.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
              <div className="min-w-0 flex-1">
                <Link to={`/services/${e.serviceId}`} className="font-medium hover:text-brand-700">{e.serviceTitle}</Link>
                {e.adminNote && <p className="text-sm text-muted">Coordinator: {e.adminNote}</p>}
              </div>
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
    <section className="space-y-3">
      <h2 className="text-xl font-semibold border-b border-line pb-2">Outcomes</h2>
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
