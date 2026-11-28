/**
 * Chapters module, shared web pieces: chapter card, principles dialog, join / leave,
 * and FL6 action buttons computed from nextStates() (never hard-coded).
 * @feature CH1 CH2 CH5 FL6
 */
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ApiError,
  CHAPTER_FLOW,
  CHAPTER_ROLE_LABELS,
  nextStates,
  stateLabel,
  type Actor,
  type ChapterDetail,
  type ChapterRole,
  type ChapterSummary,
} from '@bridge/shared';
import { api, useIndustries } from '../../api';
import { ErrorNote, ICONS, Icon, initials } from '../../components/ui';
import { stagger, trackSpotlight } from '../../lib/motion';

export function usePrinciples(enabled = true) {
  return useQuery({ queryKey: ['chapters', 'principles'], queryFn: () => api.principles().then((r) => r.principles), enabled });
}

export function useIndustryName(): (id: string | null) => string {
  const { data } = useIndustries();
  return (id) => (id === null ? 'Across industries' : (data?.find((i) => i.id === id)?.name ?? id));
}

/** Refreshes every chapter query after a membership or lifecycle change. */
export function useInvalidateChapters() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ['chapters'] });
}

export function RolePill({ role }: { role: ChapterRole }) {
  const tone = role === 'lead' ? 'lz-success' : role === 'co_lead' ? 'lz-inprogress' : role === 'panel' ? 'lz-new' : 'lz-default';
  return <span className={`lozenge ${tone}`}>{CHAPTER_ROLE_LABELS[role]}</span>;
}

export function ChapterCard({ chapter: c, parentName, index = 0 }: { chapter: ChapterSummary; parentName?: string | null; index?: number }) {
  const industryName = useIndustryName();
  return (
    <Link
      to={`/chapters/${c.slug}`}
      onMouseMove={trackSpotlight}
      style={stagger(index)}
      className="card card-interactive animate-in group flex flex-col gap-3 pt-5"
    >
      <span className="card-accent bg-gradient-to-r from-brand-700 to-sun-400" aria-hidden="true" />
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-800">
          <Icon d={ICONS.circles} className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="overline">{parentName ? `In ${parentName}` : industryName(c.industryId)}</p>
          <h3 className="text-[15px] font-semibold leading-snug text-ink transition-colors group-hover:text-brand-700">{c.name}</h3>
        </div>
        {c.myRole && <RolePill role={c.myRole} />}
      </div>
      <p className="line-clamp-2 text-sm text-muted">{c.description}</p>
      <div className="mt-auto flex items-center gap-2 border-t border-line pt-3 text-xs text-subtle">
        <span className="flex -space-x-1.5">
          {c.leads.slice(0, 3).map((l) => (
            <span key={l.userId} title={`${l.name}, ${CHAPTER_ROLE_LABELS[l.role]}`} className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-50 text-[10px] font-bold text-brand-800 ring-2 ring-card">
              {initials(l.name)}
            </span>
          ))}
        </span>
        <span className="min-w-0 flex-1 truncate">{c.leads[0] ? `Led by ${c.leads[0].name}` : 'Looking for a lead'}</span>
        <span className="flex items-center gap-1 font-semibold text-muted"><Icon d={ICONS.users} className="h-3.5 w-3.5" />{c.memberCount}</span>
      </div>
    </Link>
  );
}

/** Modal with the current principles; accepting resolves with the version (CH5). */
export function PrinciplesDialog({ onAccept, onClose, busy, error, action = 'Accept and join' }: {
  onAccept: (version: number) => void;
  onClose: () => void;
  busy?: boolean;
  error?: unknown;
  action?: string;
}) {
  const p = usePrinciples();
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="principles-title">
      <div className="absolute inset-0 bg-[#091e427a]" onClick={onClose} />
      <div className="animate-pop relative max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-xl border border-line bg-card p-6 shadow-xl">
        <p className="overline">Before you join</p>
        <h2 id="principles-title" className="mb-3 text-xl font-semibold text-ink">{p.data?.title ?? 'Chapter principles'}</h2>
        {p.data ? (
          <ol className="space-y-2 text-sm text-muted">
            {p.data.body.split('\n').filter(Boolean).map((line) => <li key={line}>{line}</li>)}
          </ol>
        ) : (
          <ErrorNote error={p.error} />
        )}
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button type="button" className="btn-subtle" onClick={onClose}>Not now</button>
          <button type="button" className="btn-primary" disabled={!p.data || busy} onClick={() => p.data && onAccept(p.data.version)}>{action}</button>
        </div>
        <div className="mt-3"><ErrorNote error={error} /></div>
      </div>
    </div>
  );
}

/** Join button that asks for the principles first when needed (409 principles_required). */
export function JoinButton({ chapter, signedIn }: { chapter: ChapterDetail; signedIn: boolean }) {
  const refresh = useInvalidateChapters();
  const [asking, setAsking] = useState(false);
  const join = useMutation({
    mutationFn: (version?: number) => api.joinChapter(chapter.slug, version ? { acceptPrinciplesVersion: version } : {}),
    onSuccess: () => {
      setAsking(false);
      refresh();
    },
    onError: (e) => {
      if (e instanceof ApiError && e.code === 'principles_required') setAsking(true);
    },
  });
  const leave = useMutation({ mutationFn: () => api.leaveChapter(chapter.slug), onSuccess: refresh });

  if (!signedIn) return <Link to="/login" className="btn-primary">Sign in to join</Link>;
  if (chapter.status !== 'active') return null;
  if (chapter.myRole) {
    return (
      <>
        {chapter.myRole !== 'lead' && (
          <button className="btn-subtle" disabled={leave.isPending} onClick={() => leave.mutate()}>Leave chapter</button>
        )}
        <ErrorNote error={leave.error} />
      </>
    );
  }
  const joinError = join.error instanceof ApiError && join.error.code === 'principles_required' ? null : join.error;
  return (
    <>
      <button className="btn-primary" disabled={join.isPending} onClick={() => join.mutate(undefined)}>Join this chapter</button>
      <ErrorNote error={joinError} />
      {asking && <PrinciplesDialog busy={join.isPending} error={joinError} onClose={() => setAsking(false)} onAccept={(v) => join.mutate(v)} />}
    </>
  );
}

/** The FL6 actors the caller is for this chapter, mirroring the API's resolve() (ADR-019). */
export function chapterActors(c: ChapterDetail): Actor[] {
  const actors: Actor[] = [];
  if (c.canReview) actors.push('admin');
  if (c.myRole === 'lead' || c.myRole === 'co_lead') actors.push('lead');
  if (c.isProposer) actors.push('author');
  return actors;
}

const ACTION_LABEL: Record<string, string> = { active: 'Approve', declined: 'Decline', withdrawn: 'Withdraw proposal', paused: 'Pause chapter', archived: 'Archive' };

/** Lifecycle buttons from nextStates(): the UI never decides which moves exist. */
export function ChapterActions({ chapter, children }: { chapter: ChapterDetail; children?: ReactNode }) {
  const refresh = useInvalidateChapters();
  const [note, setNote] = useState('');
  const move = useMutation({
    mutationFn: (to: string) => api.transition('chapter', chapter.id, to, note || undefined),
    onSuccess: () => {
      setNote('');
      refresh();
    },
  });
  const targets = [...new Set(chapterActors(chapter).flatMap((a) => nextStates(CHAPTER_FLOW, chapter.status, a)))];
  if (targets.length === 0) return <>{children}</>;
  const label = (to: string) => (chapter.status === 'paused' && to === 'active' ? 'Reopen' : (ACTION_LABEL[to] ?? stateLabel(to)));
  return (
    <div className="space-y-2">
      {chapter.canReview && chapter.status === 'proposed' && (
        <input className="input" placeholder="Note for the record (optional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
      )}
      <div className="flex flex-wrap gap-2">
        {children}
        {targets.map((to) => (
          <button
            key={to}
            className={to === 'active' ? 'btn-primary btn-sm' : 'btn-subtle btn-sm'}
            disabled={move.isPending}
            onClick={() => move.mutate(to)}
          >
            {label(to)}
          </button>
        ))}
      </div>
      <ErrorNote error={move.error} />
    </div>
  );
}
