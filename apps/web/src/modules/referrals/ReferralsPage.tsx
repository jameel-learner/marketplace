/**
 * Referrals (v3 module, ADR-024): my private workplace, ask for a referral, my requests, requests
 * routed to me, the leads' "needs a connector" list, one-time invite links, and the invite page.
 * FL7 buttons come from nextStates() with the actors the API returns; the UI never decides them.
 * Suggested referrers for the request's chapter leads (RF6, ADR-028).
 * @feature RF1 RF2 RF3 RF4 RF5 RF6 FL7
 */
import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ApiError,
  REFERRAL_FLOW,
  REFERRAL_LIMITS,
  ROUTE_REASON_LABELS,
  nextStates,
  stateLabel,
  type ReferralRequest,
} from '@bridge/shared';
import { api, useMe, useModule } from '../../api';
import { Empty, ErrorNote, ICONS, Icon, Loading, PageHeader, Panel, SectionHeading, StatusBadge, initials } from '../../components/ui';
import { PrinciplesDialog } from '../chapters/common';
import { timeAgo } from '../chapters/forum';

const useRefresh = () => {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ['referrals'] });
};

export function ReferralsPage() {
  const { data: me, isLoading } = useMe();
  const on = useModule('referrals');
  const [asking, setAsking] = useState(false);
  const mine = useQuery({ queryKey: ['referrals', 'mine'], queryFn: () => api.myReferrals().then((r) => r.referrals), enabled: !!me && on });
  const inbox = useQuery({ queryKey: ['referrals', 'inbox'], queryFn: () => api.referralInbox().then((r) => r.referrals), enabled: !!me && on });
  const connector = useQuery({ queryKey: ['referrals', 'connector'], queryFn: () => api.referralConnector().then((r) => r.referrals), enabled: !!me && on });

  // A lead is also routed to their chapter's requests: show those once, under "Needs a connector".
  const connectorIds = new Set((connector.data ?? []).map((r) => r.id));
  const forYou = (inbox.data ?? []).filter((r) => !connectorIds.has(r.id));

  if (isLoading) return <Loading />;
  if (!me) return <Panel tone="note">Please <Link className="font-semibold text-brand-700" to="/login?next=/referrals">sign in</Link> to ask for or give referrals.</Panel>;
  if (!on) return <Empty>Referrals are not switched on here.</Empty>;

  return (
    <div className="space-y-2">
      <PageHeader
        title="Referrals"
        byline="Ask people who work at a company to refer you, and help others get referred where you work."
        actions={!asking && <button className="btn-primary" onClick={() => setAsking(true)}>Ask for a referral</button>}
      />
      <div className="grid gap-6 pt-2 lg:grid-cols-[1.6fr_1fr]">
        <div className="min-w-0 space-y-2">
          {asking && <AskForm onDone={() => setAsking(false)} />}

          {(connector.data?.length ?? 0) > 0 && (
            <>
              <SectionHeading aside={<span className="text-sm text-subtle">Nobody at these companies is on Bridge yet</span>}>Needs a connector</SectionHeading>
              <div className="space-y-3">{connector.data!.map((r) => <ReferralCard key={r.id} referral={r} view="connector" />)}</div>
            </>
          )}

          <SectionHeading>Requests for you</SectionHeading>
          {inbox.isLoading ? <Loading count={1} /> : forYou.length ? (
            <div className="space-y-3">{forYou.map((r) => <ReferralCard key={r.id} referral={r} view="inbox" />)}</div>
          ) : (
            <Empty>Nothing for you right now. Add where you work so requests for your company reach you.</Empty>
          )}

          <SectionHeading>My requests</SectionHeading>
          {mine.isLoading ? <Loading count={1} /> : mine.data?.length ? (
            <div className="space-y-3">{mine.data.map((r) => <ReferralCard key={r.id} referral={r} view="mine" />)}</div>
          ) : (
            <Empty>You have not asked for a referral yet.</Empty>
          )}
          <ErrorNote error={mine.error ?? inbox.error ?? connector.error} />
        </div>
        <aside className="space-y-4">
          <WorkplaceCard />
          <div className="card space-y-2 text-sm text-muted">
            <h2 className="font-semibold text-ink">How it works</h2>
            <p>Your request goes to members who work at that company and to your chapter’s leads. You see how many it reached, not who, until someone takes it on.</p>
            <p>If nobody at the company is on Bridge, your chapter lead can invite someone with a one-time link.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}

// ── Workplace (RF1) ─────────────────────────────────────────────────────────

function WorkplaceCard() {
  const refresh = useRefresh();
  const q = useQuery({ queryKey: ['referrals', 'workplace'], queryFn: () => api.workplace().then((r) => r.workplace) });
  const [editing, setEditing] = useState(false);
  const w = q.data;
  return (
    <div className="card space-y-3">
      <h2 className="flex items-center gap-2 font-semibold text-ink"><Icon d={ICONS.building} className="h-4 w-4 text-brand-700" />Where you work</h2>
      {q.isLoading ? <Loading count={1} /> : editing || !w ? (
        <WorkplaceForm initial={w ?? null} onDone={() => { setEditing(false); refresh(); }} onCancel={w ? () => setEditing(false) : undefined} />
      ) : (
        <div className="space-y-1 text-sm">
          <p className="font-semibold text-ink">{w.company.name}{w.department ? ` · ${w.department}` : ''}</p>
          <p className="text-subtle">{w.acceptsRequests ? 'Referral requests for this company can reach you.' : 'You are not receiving referral requests.'}</p>
          <button className="btn-subtle btn-sm mt-1" onClick={() => setEditing(true)}>Change</button>
        </div>
      )}
      <p className="flex items-start gap-1.5 text-xs text-subtle"><Icon d={ICONS.lock} className="mt-0.5 h-3 w-3 shrink-0" />Private. Never shown on your profile or to other members; used only to route referral requests.</p>
    </div>
  );
}

function CompanyInput({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  const q = useQuery({ queryKey: ['referrals', 'companies', value.trim().toLowerCase()], queryFn: () => api.companies(value).then((r) => r.companies), enabled: value.trim().length >= 2 });
  return (
    <>
      <input id={id} className="input" list={`${id}-list`} required minLength={2} maxLength={80} value={value} onChange={(e) => onChange(e.target.value)} autoComplete="off" />
      <datalist id={`${id}-list`}>{(q.data ?? []).map((c) => <option key={c.id} value={c.name} />)}</datalist>
    </>
  );
}

function WorkplaceForm({ initial, onDone, onCancel }: { initial: { company: { name: string }; department: string | null; acceptsRequests: boolean } | null; onDone: () => void; onCancel?: () => void }) {
  const [company, setCompany] = useState(initial?.company.name ?? '');
  const [department, setDepartment] = useState(initial?.department ?? '');
  const [accepts, setAccepts] = useState(initial?.acceptsRequests ?? true);
  const save = useMutation({
    mutationFn: (clear: boolean) => api.saveWorkplace(clear ? { companyName: null } : { companyName: company, department: department.trim() || null, acceptsRequests: accepts }),
    onSuccess: onDone,
  });
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save.mutate(false); }}>
      <div>
        <label className="label" htmlFor="wp-company">Company</label>
        <CompanyInput id="wp-company" value={company} onChange={setCompany} />
      </div>
      <div>
        <label className="label" htmlFor="wp-dept">Department or team (optional)</label>
        <input id="wp-dept" className="input" maxLength={80} value={department} onChange={(e) => setDepartment(e.target.value)} />
      </div>
      <label className="flex items-center gap-2 text-sm text-ink">
        <input type="checkbox" checked={accepts} onChange={(e) => setAccepts(e.target.checked)} />
        Send me referral requests for this company
      </label>
      <div className="flex flex-wrap gap-2">
        <button className="btn-primary btn-sm" disabled={save.isPending}>Save</button>
        {onCancel && <button type="button" className="btn-subtle btn-sm" onClick={onCancel}>Cancel</button>}
        {initial && <button type="button" className="btn-subtle btn-sm" onClick={() => save.mutate(true)}>Remove</button>}
      </div>
      <ErrorNote error={save.error} />
    </form>
  );
}

// ── Ask (RF2) ───────────────────────────────────────────────────────────────

function AskForm({ onDone }: { onDone: () => void }) {
  const refresh = useRefresh();
  const qc = useQueryClient();
  const chapters = useQuery({ queryKey: ['chapters', 'mine'], queryFn: () => api.myChapters().then((r) => r.chapters) });
  const [company, setCompany] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [jobUrl, setJobUrl] = useState('');
  const [note, setNote] = useState('');
  const [chapterId, setChapterId] = useState('');
  const [postInChapter, setPostInChapter] = useState(false);
  const [share, setShare] = useState(false);
  const [askingPrinciples, setAskingPrinciples] = useState(false);
  const send = useMutation({
    mutationFn: () =>
      api.requestReferral({
        companyName: company,
        roleTitle,
        jobUrl: jobUrl.trim() || null,
        note,
        chapterId: chapterId || null,
        postInChapter: !!chapterId && postInChapter,
        shareProfile: share as true,
      }),
    onSuccess: () => {
      refresh();
      qc.invalidateQueries({ queryKey: ['chapters'] });
      onDone();
    },
    onError: (e) => {
      if (e instanceof ApiError && e.code === 'principles_required') setAskingPrinciples(true);
    },
  });
  const accept = useMutation({ mutationFn: (v: number) => api.acceptPrinciples(v), onSuccess: () => { setAskingPrinciples(false); send.mutate(); } });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    send.mutate();
  };
  return (
    <form className="card grid gap-4 sm:grid-cols-2" onSubmit={submit}>
      <h2 className="font-semibold text-ink sm:col-span-2">Ask for a referral</h2>
      <div>
        <label className="label" htmlFor="rr-company">Company</label>
        <CompanyInput id="rr-company" value={company} onChange={setCompany} />
      </div>
      <div>
        <label className="label" htmlFor="rr-role">Role</label>
        <input id="rr-role" className="input" required minLength={2} maxLength={100} value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} />
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor="rr-url">Job link (optional)</label>
        <input id="rr-url" type="url" className="input" placeholder="https://" maxLength={500} value={jobUrl} onChange={(e) => setJobUrl(e.target.value)} />
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor="rr-note">Why you are a good fit</label>
        <textarea id="rr-note" className="input min-h-28" required minLength={20} maxLength={1500} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="rr-chapter">Chapter (optional)</label>
        <select id="rr-chapter" className="input" value={chapterId} onChange={(e) => setChapterId(e.target.value)}>
          <option value="">None: send to the leads of my chapters</option>
          {(chapters.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>
      <label className="flex items-center gap-2 self-end pb-2 text-sm text-ink">
        <input type="checkbox" disabled={!chapterId} checked={!!chapterId && postInChapter} onChange={(e) => setPostInChapter(e.target.checked)} />
        Also post it in the chapter forum
      </label>
      <label className="flex items-start gap-2 text-sm text-ink sm:col-span-2">
        <input type="checkbox" className="mt-1" required checked={share} onChange={(e) => setShare(e.target.checked)} />
        <span>
          Share my headline and portfolio with the people this request reaches
          <span className="block text-xs text-subtle">They need it to refer you. Your request never shows them who else it reached.</span>
        </span>
      </label>
      <div className="flex items-center gap-2 sm:col-span-2">
        <button className="btn-primary" disabled={send.isPending || !share}>Send request</button>
        <button type="button" className="btn-subtle" onClick={onDone}>Cancel</button>
        <span className="text-xs text-subtle">Up to {REFERRAL_LIMITS.activePerPerson} open requests at a time.</span>
      </div>
      <div className="sm:col-span-2"><ErrorNote error={send.error instanceof ApiError && send.error.code === 'principles_required' ? null : send.error} /></div>
      {askingPrinciples && <PrinciplesDialog action="Accept and send" busy={accept.isPending} error={accept.error} onClose={() => setAskingPrinciples(false)} onAccept={(v) => accept.mutate(v)} />}
    </form>
  );
}

// ── One request ─────────────────────────────────────────────────────────────

const ACTION_LABEL: Record<string, string> = {
  claimed: 'I’ll refer',
  referred: 'I’ve referred them',
  interviewing: 'Interviewing',
  hired: 'Hired!',
  not_selected: 'Not selected',
  closed: 'Close request',
};

export function ReferralCard({ referral: r, view }: { referral: ReferralRequest; view: 'mine' | 'inbox' | 'connector' | 'post' }) {
  const refresh = useRefresh();
  const qc = useQueryClient();
  const after = () => {
    refresh();
    qc.invalidateQueries({ queryKey: ['chapters'] });
  };
  const move = useMutation({ mutationFn: (to: string) => api.transition('referral', r.id, to), onSuccess: after });
  const decline = useMutation({ mutationFn: () => api.declineReferral(r.id), onSuccess: after });
  const targets = [...new Set(r.myActors.flatMap((a) => nextStates(REFERRAL_FLOW, r.status, a)))];
  const label = (to: string) => (r.status === 'claimed' && to === 'open' ? 'Let it go' : (ACTION_LABEL[to] ?? stateLabel(to)));
  const showRequester = view !== 'mine';
  const canDecline = r.status === 'open' && r.myRoute && r.myRoute.response === null && !r.myActors.includes('author');

  return (
    <article className="card space-y-3">
      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="overline">{r.company.name}{r.chapter ? ` · ${r.chapter.name}` : ''}</p>
          <h3 className="font-semibold text-ink">{r.roleTitle}</h3>
        </div>
        <StatusBadge status={r.status} />
      </div>

      {showRequester && (
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-50 text-xs font-bold text-brand-800">{initials(r.requester.name)}</span>
          <span className="min-w-0 text-sm">
            <span className="block font-semibold text-ink">{r.requester.name}</span>
            <span className="block text-xs text-subtle">{r.requester.headline ?? 'Bridge member'}{r.requester.yearsExperience !== null ? ` · ${r.requester.yearsExperience} yrs` : ''}</span>
          </span>
        </div>
      )}
      <p className="whitespace-pre-wrap text-sm text-muted">{r.note}</p>
      {r.jobUrl && <a className="text-sm text-brand-700 hover:underline" href={r.jobUrl} target="_blank" rel="noreferrer">Job posting ↗</a>}
      {showRequester && r.requester.portfolio.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {r.requester.portfolio.map((p) =>
            p.url ? <a key={p.id} className="chip hover:text-brand-700" href={p.url} target="_blank" rel="noreferrer">{p.title} ↗</a> : <span key={p.id} className="chip">{p.title}</span>,
          )}
        </div>
      )}

      <div className="space-y-1 text-xs text-subtle">
        {r.reach && (
          <p>
            Reached {r.reach.employees} {r.reach.employees === 1 ? 'person' : 'people'} at {r.company.name}
            {r.reach.leads ? `, ${r.reach.leads} chapter ${r.reach.leads === 1 ? 'lead' : 'leads'}` : ''}
            {r.reach.forwarded ? `, ${r.reach.forwarded} by invite or offer` : ''}
            {r.reach.declined ? ` · ${r.reach.declined} could not help` : ''}
          </p>
        )}
        {r.referrer && <p>Taken on by <strong className="text-ink">{r.referrer.name}</strong></p>}
        {r.myRoute && view !== 'mine' && <p>{ROUTE_REASON_LABELS[r.myRoute.reason]}{r.myRoute.response === 'declined' ? ' · you said you cannot help' : ''}</p>}
        {r.status === 'hired' && <p className="text-[var(--lz-success-fg)]">Hired! A facilitator will verify the outcome.</p>}
        <p>Asked {timeAgo(r.createdAt)}{r.updatedAt !== r.createdAt ? ` · updated ${timeAgo(r.updatedAt)}` : ''}</p>
      </div>

      {(targets.length > 0 || canDecline || r.canInvite) && (
        <div className="flex flex-wrap gap-2 border-t border-line pt-3">
          {targets.map((to) => (
            <button key={to} className={to === 'claimed' || to === 'referred' || to === 'hired' ? 'btn-primary btn-sm' : 'btn-subtle btn-sm'} disabled={move.isPending} onClick={() => move.mutate(to)}>
              {label(to)}
            </button>
          ))}
          {canDecline && <button className="btn-subtle btn-sm" disabled={decline.isPending} onClick={() => decline.mutate()}>I can’t help</button>}
          {r.canInvite && <InviteButton id={r.id} connector={view === 'connector'} />}
        </div>
      )}
      <ErrorNote error={move.error ?? decline.error} />
      {r.status === 'open' && r.chapter && r.myActors.includes('lead') && <Suggestions referral={r} />}
    </article>
  );
}

/** RF6: members the chapter leads might ask, with reasons; never their workplace (ADR-028). */
function Suggestions({ referral: r }: { referral: ReferralRequest }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const q = useQuery({ queryKey: ['referrals', 'suggestions', r.id], queryFn: () => api.referralSuggestions(r.id).then((x) => x.suggestions), enabled: open });
  const ask = useMutation({
    mutationFn: (userId: string) => api.askReferrer(r.id, userId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['referrals'] });
    },
  });
  if (!open) {
    return <button className="btn-subtle btn-sm" onClick={() => setOpen(true)}>Suggested people to ask</button>;
  }
  return (
    <div className="space-y-2 rounded-lg border border-line bg-raised/40 p-3">
      <div className="flex items-center gap-2">
        <h4 className="text-sm font-semibold text-ink">Suggested people to ask</h4>
        <span className="text-xs text-subtle">Only you and the other chapter leads see this</span>
        <button className="btn-subtle btn-sm ml-auto" onClick={() => setOpen(false)}>Hide</button>
      </div>
      {q.isLoading ? <Loading count={1} /> : q.data?.length ? (
        <ul className="divide-y divide-line">
          {q.data.map((s) => (
            <li key={s.userId} className="flex flex-wrap items-center gap-3 py-2 text-sm">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-50 text-xs font-bold text-brand-800">{initials(s.name)}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-ink">{s.name}</span>
                <span className="block text-xs text-subtle">{s.headline ? `${s.headline} · ` : ''}{s.reasons.join(' · ')}</span>
              </span>
              <button className="btn-primary btn-sm" disabled={ask.isPending} onClick={() => ask.mutate(s.userId)}>Ask</button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-subtle">Nobody else to suggest yet. Invite someone who works there with a link.</p>
      )}
      <ErrorNote error={q.error ?? ask.error} />
    </div>
  );
}

/** RF3 / RF4: a one-time link the member sends themselves; Bridge emails nobody (ADR-024). */
function InviteButton({ id, connector }: { id: string; connector: boolean }) {
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const create = useMutation({
    mutationFn: () => api.createReferralInvite(id),
    onSuccess: (r) => setLink(`${window.location.origin}/referrals/invite/${r.token}`),
  });
  if (!link) {
    return (
      <>
        <button className="btn-subtle btn-sm" disabled={create.isPending} onClick={() => create.mutate()}>
          {connector ? 'Invite someone who works there' : 'Forward to a colleague'}
        </button>
        <ErrorNote error={create.error} />
      </>
    );
  }
  const text = `Could you help with a referral on Bridge? ${link}`;
  return (
    <div className="basis-full space-y-2 rounded-lg border border-line bg-raised/50 p-3 text-sm">
      <p className="text-muted">Send this one-time link yourself. It works once and expires in {REFERRAL_LIMITS.inviteDays} days.</p>
      <div className="flex flex-wrap items-center gap-2">
        <input className="input min-w-0 flex-1 font-mono text-xs" readOnly value={link} aria-label="Invite link" onFocus={(e) => e.target.select()} />
        <button
          className="btn-subtle btn-sm"
          onClick={() => {
            void navigator.clipboard?.writeText(link).then(() => setCopied(true)).catch(() => setCopied(false));
          }}
        >
          {copied ? 'Copied' : 'Copy'}
        </button>
        <a className="btn-subtle btn-sm" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">WhatsApp</a>
      </div>
    </div>
  );
}

/** On a `referral` forum post: the request (if the caller may see it), or "I can refer" for members. */
export function PostReferral({ postId }: { postId: string }) {
  const on = useModule('referrals');
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['referrals', 'by-post', postId], queryFn: () => api.referralForPost(postId), enabled: on });
  const volunteer = useMutation({
    mutationFn: (id: string) => api.volunteerReferral(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['referrals'] }),
  });
  if (!on || !q.data) return null;
  if (q.data.referral) return <ReferralCard referral={q.data.referral} view="post" />;
  if (!q.data.canVolunteer || !q.data.requestId) return null;
  const id = q.data.requestId;
  return (
    <Panel tone="info">
      <span className="flex flex-wrap items-center gap-3">
        Work at this company, or know someone who does?
        <button className="btn-primary btn-sm" disabled={volunteer.isPending} onClick={() => volunteer.mutate(id)}>I can refer</button>
      </span>
      <ErrorNote error={volunteer.error} />
    </Panel>
  );
}

// ── Invite page (/referrals/invite/:token) ──────────────────────────────────

export function InvitePage() {
  const { token = '' } = useParams();
  const { data: me } = useMe();
  const refresh = useRefresh();
  const q = useQuery({ queryKey: ['referrals', 'invite', token], queryFn: () => api.referralInvite(token).then((r) => r.invite), retry: false });
  const [askingPrinciples, setAskingPrinciples] = useState(false);
  const accept = useMutation({
    mutationFn: (version?: number) => api.acceptReferralInvite(token, version ? { acceptPrinciplesVersion: version } : {}),
    onSuccess: () => { setAskingPrinciples(false); refresh(); },
    onError: (e) => { if (e instanceof ApiError && e.code === 'principles_required') setAskingPrinciples(true); },
  });
  const i = q.data;
  if (q.isLoading) return <Loading />;
  if (!i) return <div className="space-y-3"><ErrorNote error={q.error} /><Link className="text-brand-700" to="/">Go to Bridge</Link></div>;
  const done = accept.data?.referral;
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <PageHeader title="Can you help with a referral?" byline={<>{i.invitedBy} thinks you could help a Bridge member get referred.</>} />
      <div className="card space-y-2">
        <p className="overline">{i.company}{i.chapter ? ` · ${i.chapter.name} chapter` : ''}</p>
        <h2 className="text-lg font-semibold text-ink">{i.roleTitle}</h2>
        <p className="text-sm text-muted">Accept to see who is asking, their note and portfolio, and decide whether you can refer them. Nothing is shared about you until you accept.</p>
        {i.chapter && <p className="text-xs text-subtle">Accepting also makes you a member of the {i.chapter.name} chapter.</p>}
      </div>
      {done ? (
        <div className="space-y-3">
          <Panel tone="success">Thank you. The request is now in your referrals.</Panel>
          <ReferralCard referral={done} view="inbox" />
          <Link className="text-brand-700" to="/referrals">Go to my referrals</Link>
        </div>
      ) : !i.usable ? (
        <Panel tone="note">This link has been used, has expired, or the request is closed.</Panel>
      ) : !me ? (
        <Link className="btn-primary" to={`/login?next=${encodeURIComponent(`/referrals/invite/${token}`)}`}>Sign in or join to accept</Link>
      ) : (
        <button className="btn-primary" disabled={accept.isPending} onClick={() => accept.mutate(undefined)}>Accept and see the request</button>
      )}
      <ErrorNote error={accept.error instanceof ApiError && accept.error.code === 'principles_required' ? null : accept.error} />
      {askingPrinciples && <PrinciplesDialog action="Accept and continue" busy={accept.isPending} onClose={() => setAskingPrinciples(false)} onAccept={(v) => accept.mutate(v)} />}
    </div>
  );
}
