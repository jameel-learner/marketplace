/**
 * Training batch / project card with its timeline (A19, FL5). Used on the recipient,
 * donor and facilitator pages. Status buttons come from nextStates() for the viewer's
 * actor; milestones can be ticked by facilitators and the delivering providers. BatchForm forms batches (P16).
 * @feature A19 FL5 P16 U4
 */
import { useState } from 'react';
import { Link } from 'react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { DELIVERY_FLOW, DELIVERY_KIND_LABELS, nextStates, stateLabel, type Actor, type Delivery, type DeliveryKind, type Enrollment, type MilestoneInput } from '@bridge/shared';
import { api } from '../api';
import { stagger, trackSpotlight } from '../lib/motion';
import { ErrorNote, ICONS, Icon, StatusBadge, TypeTile, initials } from './ui';

const DAY = 86_400_000;
const toMs = (d: string) => Date.parse(`${d.slice(0, 10)}T00:00:00Z`);
const todayIso = () => new Date().toISOString().slice(0, 10);
const fmt = (d: string, withYear = false) =>
  new Date(toMs(d)).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}), timeZone: 'UTC' });

/** Horizontal timeline: span from start to end, a "today" marker, numbered milestone dots. */
export function Timeline({ delivery: d, canEdit, onToggle, busy }: {
  delivery: Delivery;
  canEdit: boolean;
  onToggle: (milestoneId: string) => void;
  busy: boolean;
}) {
  const start = toMs(d.startsOn);
  const end = toMs(d.endsOn) + DAY; // the end date is inclusive
  const span = Math.max(end - start, DAY);
  const today = toMs(todayIso());
  const pct = (ms: number) => Math.min(100, Math.max(0, ((ms - start) / span) * 100));
  const todayPct = pct(today + DAY / 2);
  const live = d.status === 'in_progress' || d.status === 'planned';
  const done = d.milestones.filter((m) => m.doneAt).length;
  const closed = d.status === 'completed' || d.status === 'cancelled';

  return (
    <div className="space-y-3">
      <div className="relative pt-6 pb-1">
        {/* track and elapsed time */}
        <div className="relative h-2 overflow-hidden rounded-full bg-raised">
          <div
            className="grow-x h-full rounded-full bg-gradient-to-r from-brand-700 to-[#0b8fb0]"
            style={{ width: `${d.status === 'completed' ? 100 : todayPct}%`, opacity: d.status === 'cancelled' ? 0.35 : 1 }}
          />
        </div>
        {/* today marker */}
        {live && today >= start && today < end && (
          <span className="absolute top-0 flex -translate-x-1/2 flex-col items-center" style={{ left: `${todayPct}%` }} aria-hidden="true">
            <span className="rounded bg-sun-400 px-1 text-[10px] font-bold leading-4 text-[#10304f]">Today</span>
            <span className="h-4 w-0.5 bg-sun-400" />
          </span>
        )}
        {/* milestone dots */}
        {d.milestones.map((m, i) => {
          const due = toMs(m.dueOn) + DAY / 2;
          const overdue = !m.doneAt && toMs(m.dueOn) < today && !closed;
          return (
            <span
              key={m.id}
              title={`${i + 1}. ${m.title} · ${fmt(m.dueOn)}${m.doneAt ? ' · done' : overdue ? ' · overdue' : ''}`}
              className={`absolute top-[21px] flex h-4 w-4 -translate-x-1/2 items-center justify-center rounded-full text-[9px] font-bold ring-2 ring-card ${
                m.doneAt ? 'bg-[var(--lz-success-fg)] text-card' : overdue ? 'bg-[var(--lz-moved-bg)] text-[var(--lz-moved-fg)] outline outline-1 outline-[var(--lz-moved-fg)]' : 'bg-card text-muted outline outline-1 outline-line'
              }`}
              style={{ left: `${pct(due)}%` }}
            >
              {i + 1}
            </span>
          );
        })}
      </div>
      <div className="flex justify-between text-[11px] text-subtle tabular-nums">
        <span>{fmt(d.startsOn, true)}</span>
        <span>{done} of {d.milestones.length} milestones done</span>
        <span>{fmt(d.endsOn, true)}</span>
      </div>
      {d.milestones.length > 0 && (
        <ol className="grid gap-1 sm:grid-cols-2">
          {d.milestones.map((m, i) => {
            const overdue = !m.doneAt && toMs(m.dueOn) < today && !closed;
            const body = (
              <>
                <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${m.doneAt ? 'bg-[var(--lz-success-fg)] text-card' : 'bg-raised text-muted'}`}>
                  {m.doneAt ? '✓' : i + 1}
                </span>
                <span className={`min-w-0 flex-1 truncate ${m.doneAt ? 'text-muted line-through decoration-subtle' : 'text-ink'}`}>{m.title}</span>
                <span className={`shrink-0 tabular-nums ${overdue ? 'font-semibold text-[var(--lz-moved-fg)]' : 'text-subtle'}`}>{overdue ? 'Overdue · ' : ''}{fmt(m.dueOn)}</span>
              </>
            );
            return (
              <li key={m.id}>
                {canEdit && !closed ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onToggle(m.id)}
                    className="flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left text-xs transition-colors hover:bg-hover"
                    title={m.doneAt ? 'Mark as not done' : 'Mark as done'}
                  >
                    {body}
                  </button>
                ) : (
                  <div className="flex items-center gap-2 px-1.5 py-1 text-xs">{body}</div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

/** Card for one batch or project. `actor` decides which buttons appear (from flows.ts). */
export function DeliveryCard({ delivery: d, actor, index = 0, children }: {
  delivery: Delivery;
  actor: Actor;
  index?: number;
  children?: React.ReactNode;
}) {
  const qc = useQueryClient();
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['deliveries'] });
    qc.invalidateQueries({ queryKey: ['admin'] });
  };
  const toggle = useMutation({ mutationFn: (mid: string) => api.toggleMilestone(d.id, mid), onSuccess: refresh });
  const move = useMutation({ mutationFn: (to: string) => api.transition('delivery', d.id, to), onSuccess: refresh });
  const canEdit = actor === 'admin' || actor === 'provider';
  const moves = nextStates(DELIVERY_FLOW, d.status, actor);

  return (
    <article className="card card-interactive animate-in space-y-4 pt-5" style={stagger(index, 60)} onMouseMove={trackSpotlight}>
      <span
        className="card-accent"
        style={{ background: d.kind === 'project' ? 'linear-gradient(90deg, var(--c-sun-700), #e8bd51)' : 'linear-gradient(90deg, var(--c-brand-700), #0b8fb0)' }}
        aria-hidden="true"
      />
      <header className="flex flex-wrap items-start gap-3">
        <TypeTile type={d.serviceType} />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 overline">
            <Icon d={d.kind === 'project' ? ICONS.flag : ICONS.calendar} className="h-3 w-3" />
            {DELIVERY_KIND_LABELS[d.kind]}
          </p>
          <h3 className="font-semibold leading-snug text-ink">{d.title}</h3>
          <Link to={`/services/${d.serviceId}`} className="text-xs text-subtle hover:text-brand-700 hover:underline">{d.serviceTitle}</Link>
        </div>
        <StatusBadge status={d.status} />
      </header>

      <Timeline delivery={d} canEdit={canEdit} onToggle={(mid) => toggle.mutate(mid)} busy={toggle.isPending} />

      <footer className="flex flex-wrap items-center gap-3 border-t border-line pt-3 text-xs text-subtle">
        {d.members ? (
          <span className="flex items-center">
            {d.members.slice(0, 5).map((m) => (
              <span key={m.enrollmentId} title={m.name ?? ''} className="-ml-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-brand-50 text-[9px] font-bold text-brand-800 ring-2 ring-card first:ml-0">
                {initials(m.name ?? '?')}
              </span>
            ))}
            <span className="ml-2">{d.memberCount} {d.memberCount === 1 ? 'job seeker' : 'job seekers'}</span>
          </span>
        ) : (
          <span className="flex items-center gap-1"><Icon d={ICONS.users} className="h-3.5 w-3.5" />{d.memberCount} {d.memberCount === 1 ? 'person' : 'people'} in this {d.kind === 'project' ? 'project' : 'batch'}</span>
        )}
        {d.donorNames.length > 0 && <span className="flex items-center gap-1"><Icon d={ICONS.gift} className="h-3.5 w-3.5" />{d.donorNames.join(', ')}</span>}
        {d.notes && <span className="min-w-0 flex-1 truncate" title={d.notes}>{d.notes}</span>}
        <span className="ml-auto flex flex-wrap gap-1.5">
          {moves.map((to) => (
            <button key={to} className={to === 'cancelled' ? 'btn-secondary btn-sm' : 'btn-primary btn-sm'} disabled={move.isPending} onClick={() => move.mutate(to)}>
              {to === 'in_progress' ? 'Start' : to === 'completed' ? 'Mark complete' : to === 'cancelled' ? 'Cancel' : stateLabel(to)}
            </button>
          ))}
        </span>
      </footer>
      {children}
      <ErrorNote error={toggle.error ?? move.error} />
    </article>
  );
}

// ── Forming batches (A19, P16) ───────────────────────────────────────────────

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

/**
 * A19/P16: place accepted people waiting for a batch into a new batch (or project) or an existing one. Used by the
 * facilitator console and the provider page (ADR-036).
 */
export function BatchForm({ serviceId, serviceTitle, kind, candidates, existing, onDone }: {
  serviceId: string; serviceTitle: string; kind: DeliveryKind; candidates: Enrollment[]; existing: Delivery[]; onDone: () => void;
}) {
  const qc = useQueryClient();
  const [target, setTarget] = useState<string>('new');
  const [picked, setPicked] = useState<string[]>(candidates.map((e) => e.id));
  const [title, setTitle] = useState(`${serviceTitle.split(':')[0]} · ${kind === 'batch' ? 'batch' : 'project'} ${new Date().toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}`);
  const [startsOn, setStartsOn] = useState(addDays(3));
  const [endsOn, setEndsOn] = useState(addDays(52));
  const [milestones, setMilestones] = useState<MilestoneInput[]>(defaultMilestones(kind));
  const done = () => {
    for (const key of [['admin'], ['deliveries'], ['batch-queue'], ['my-services']]) qc.invalidateQueries({ queryKey: key });
    onDone();
  };
  const save = useMutation({
    mutationFn: () =>
      target === 'new'
        ? api.createDelivery({ serviceId, title, startsOn, endsOn, milestones, enrollmentIds: picked })
        : api.addDeliveryMembers(target, picked),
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
