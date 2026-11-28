/**
 * Chapter forum (web): the feed on a chapter page, the post page with replies, anonymous
 * posting, a suggested service with one-click apply, reports and moderation (ADR-022).
 * Every rule (who sees whom, who moderates) comes from the API's flags, never from the UI.
 * Help requests (CH8, FL8): status, triage form and buttons from nextStates(); the chapter
 * team's help desk (CH11).
 * Forum suspensions (CH13, ADR-026): notice, facilitator list with lift, suspend form.
 * @feature CH6 CH7 CH8 CH9 CH11 CH12 CH13 RC1
 */
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ApiError,
  CHAPTER_ROLE_LABELS,
  FORUM_LIMITS,
  HELP_FLOW,
  POST_KINDS,
  PROBLEM_TYPES,
  PROBLEM_TYPE_LABELS,
  canTransition,
  nextStates,
  POST_KIND_HINTS,
  POST_KIND_LABELS,
  REPORT_REASONS,
  REPORT_REASON_LABELS,
  SERVICE_TYPE_LABELS,
  stateLabel,
  type ChapterDetail,
  type ForumAuthor,
  type ForumReply,
  type ModerationAction,
  type PostDetail,
  type PostKind,
  type PostSummary,
  type ProblemType,
  type ReportReason,
  type ServiceSummary,
} from '@bridge/shared';
import { api, useMe } from '../../api';
import { CostPill, Empty, ErrorNote, ICONS, Icon, Loading, PageHeader, Panel, SectionHeading, StatTile, StatusBadge, TypeTile, initials } from '../../components/ui';
import { PrinciplesDialog } from './common';
import { PostReferral } from '../referrals/ReferralsPage';
import { usePlaybook } from './Playbook';

// ── Small pieces ────────────────────────────────────────────────────────────

/** D1 stores UTC "YYYY-MM-DD HH:MM:SS". */
export function timeAgo(sqlTime: string): string {
  const t = Date.parse(sqlTime.replace(' ', 'T') + 'Z');
  if (Number.isNaN(t)) return sqlTime;
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} d ago`;
  return new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

const KIND_TONE: Record<PostKind, string> = {
  discussion: 'lz-default',
  help: 'lz-inprogress',
  referral: 'lz-new',
  story: 'lz-success',
  promotion: 'lz-moved',
};

export function KindPill({ kind }: { kind: PostKind }) {
  return <span className={`lozenge ${KIND_TONE[kind]}`}>{POST_KIND_LABELS[kind]}</span>;
}

function AuthorLine({ author, at, anonymous }: { author: ForumAuthor; at: string; anonymous: boolean }) {
  const hiddenName = author.userId === null;
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-subtle">
      <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${hiddenName ? 'bg-raised text-muted' : 'bg-brand-50 text-brand-800'}`}>
        {hiddenName ? <Icon d={ICONS.lock} className="h-3 w-3" /> : initials(author.name)}
      </span>
      <span className="font-semibold text-ink">{author.isMe ? `${author.name} (you)` : author.name}</span>
      {author.chapterRole && author.chapterRole !== 'member' && <span>{CHAPTER_ROLE_LABELS[author.chapterRole]}</span>}
      {anonymous && author.revealed && (
        <span className="flex items-center gap-1 text-sun-700" title="Other members see “Anonymous member”">
          <Icon d={ICONS.lock} className="h-3 w-3" />{author.isMe ? 'posted anonymously' : 'anonymous to members'}
        </span>
      )}
      <span aria-hidden="true">·</span>
      <span>{timeAgo(at)}</span>
    </span>
  );
}

/** Asks for the principles when the API answers principles_required, then retries (CH5). */
function usePrinciplesRetry() {
  const [asking, setAsking] = useState(false);
  const onError = (e: unknown) => {
    if (e instanceof ApiError && e.code === 'principles_required') setAsking(true);
  };
  const visibleError = (e: unknown) => (e instanceof ApiError && e.code === 'principles_required' ? null : e);
  return { asking, setAsking, onError, visibleError };
}

// ── Feed on the chapter page (CH6) ──────────────────────────────────────────

export function ChapterForum({ chapter: c }: { chapter: ChapterDetail }) {
  const [kind, setKind] = useState<PostKind | ''>('');
  const [composing, setComposing] = useState(false);
  const [showReports, setShowReports] = useState(false);
  const f = c.forum;

  const feed = useInfiniteQuery({
    queryKey: ['chapters', 'posts', c.slug, kind],
    queryFn: ({ pageParam }) => api.chapterPosts(c.slug, { kind: kind || undefined, cursor: pageParam }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    enabled: f.canRead,
  });

  const heading = (
    <SectionHeading
      aside={
        <span className="flex items-center gap-2">
          {f.canModerate && (f.openReports ?? 0) > 0 && (
            <button className="btn-subtle btn-sm" onClick={() => setShowReports((v) => !v)}>
              <Icon d={ICONS.flag} className="h-3.5 w-3.5" />{f.openReports} to review
            </button>
          )}
          {f.canPost && !composing && <button className="btn-primary btn-sm" onClick={() => setComposing(true)}>New post</button>}
        </span>
      }
    >
      Forum
    </SectionHeading>
  );

  if (!f.canRead) {
    return (
      <section>
        {heading}
        <div className="card flex items-center gap-3 text-sm text-muted">
          <Icon d={ICONS.lock} className="h-5 w-5 shrink-0 text-brand-700" />
          <span>
            {f.postCount > 0 ? `${f.postCount} ${f.postCount === 1 ? 'post' : 'posts'} from members. ` : ''}
            The forum is for chapter members: join to read, ask for help or share a referral request.
          </span>
        </div>
      </section>
    );
  }

  const posts = feed.data?.pages.flatMap((p) => p.posts) ?? [];
  return (
    <section className="space-y-3">
      {heading}
      {c.status !== 'active' && <Panel tone="note">This chapter is {stateLabel(c.status).toLowerCase()}, so its forum is read-only.</Panel>}
      {f.mySuspension && <SuspendedNotice s={f.mySuspension} />}
      {f.canSuspend && <SuspensionsList slug={c.slug} />}
      {f.isTeam && <HelpDesk slug={c.slug} />}
      {showReports && f.canModerate && <ReportsQueue slug={c.slug} />}
      {composing && <PostComposer chapter={c} onDone={() => setComposing(false)} />}

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter posts by kind">
        {(['', ...POST_KINDS] as const).map((k) => (
          <button
            key={k || 'all'}
            className={`chip ${kind === k ? 'bg-brand-700 text-white' : ''}`}
            aria-pressed={kind === k}
            onClick={() => setKind(k)}
          >
            {k ? POST_KIND_LABELS[k] : 'All'}
          </button>
        ))}
      </div>

      {feed.isLoading ? (
        <Loading />
      ) : posts.length ? (
        <ul className="card divide-y divide-line p-0">
          {posts.map((p) => <PostRow key={p.id} post={p} />)}
        </ul>
      ) : (
        <Empty>{kind ? `No ${POST_KIND_LABELS[kind].toLowerCase()} posts yet.` : 'No posts yet. Start the conversation.'}</Empty>
      )}
      <ErrorNote error={feed.error} />
      {feed.hasNextPage && (
        <button className="btn-subtle w-full" disabled={feed.isFetchingNextPage} onClick={() => feed.fetchNextPage()}>
          {feed.isFetchingNextPage ? 'Loading…' : 'Show older posts'}
        </button>
      )}
    </section>
  );
}

function PostRow({ post: p }: { post: PostSummary }) {
  return (
    <li>
      <Link to={`/chapters/${p.chapter.slug}/posts/${p.id}`} className="group block space-y-1.5 px-4 py-3 hover:bg-raised/60">
        <span className="flex flex-wrap items-center gap-2">
          <KindPill kind={p.kind} />
          {p.help && <StatusBadge status={p.help.status} />}
          {p.help?.problemType && <span className="chip">{PROBLEM_TYPE_LABELS[p.help.problemType]}</span>}
          {p.hidden && <span className="lozenge lz-removed">Hidden</span>}
          {(p.openReports ?? 0) > 0 && <span className="lozenge lz-removed">{p.openReports} reported</span>}
          <span className="ml-auto flex items-center gap-1 text-xs text-subtle"><Icon d={ICONS.chat} className="h-3.5 w-3.5" />{p.replyCount}</span>
        </span>
        <span className="block font-semibold text-ink group-hover:text-brand-700">{p.title}</span>
        <span className="line-clamp-2 block text-sm text-muted">{p.excerpt}</span>
        <AuthorLine author={p.author} at={p.lastActivityAt === p.createdAt ? p.createdAt : p.lastActivityAt} anonymous={p.anonymous} />
      </Link>
    </li>
  );
}

function PostComposer({ chapter: c, onDone }: { chapter: ChapterDetail; onDone: () => void }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [kind, setKind] = useState<PostKind>('discussion');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [anonymous, setAnonymous] = useState(false);
  const pr = usePrinciplesRetry();
  const create = useMutation({
    mutationFn: (version?: number) => api.createPost(c.slug, { kind, title, body, anonymous, acceptPrinciplesVersion: version }),
    onSuccess: ({ post }) => {
      qc.invalidateQueries({ queryKey: ['chapters'] });
      onDone();
      navigate(`/chapters/${c.slug}/posts/${post.id}`);
    },
    onError: pr.onError,
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    create.mutate(undefined);
  };
  return (
    <form className="card space-y-3" onSubmit={submit}>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Kind of post">
        {POST_KINDS.map((k) => (
          <label key={k} className={`chip cursor-pointer ${kind === k ? 'bg-brand-700 text-white' : ''}`}>
            <input type="radio" name="kind" value={k} className="sr-only" checked={kind === k} onChange={() => setKind(k)} />
            {POST_KIND_LABELS[k]}
          </label>
        ))}
      </div>
      <p className="text-xs text-subtle">
        {POST_KIND_HINTS[kind]}
        {kind === 'help' && <> Many answers are already in the <Link className="font-semibold text-brand-700" to={`/chapters/${c.slug}/playbook`}>chapter playbook</Link>.</>}
      </p>
      <div>
        <label className="label" htmlFor="post-title">Title</label>
        <input id="post-title" className="input" required minLength={5} maxLength={140} value={title} onChange={(e) => setTitle(e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="post-body">Details</label>
        <textarea id="post-body" className="input min-h-32" required minLength={10} maxLength={5000} value={body} onChange={(e) => setBody(e.target.value)} />
      </div>
      <label className="flex items-start gap-2 text-sm text-ink">
        <input type="checkbox" className="mt-1" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} />
        <span>
          Post anonymously
          <span className="block text-xs text-subtle">Members see “Anonymous member”. The chapter lead, co-leads, triage panel and facilitators can still see it is you, so they can help.</span>
        </span>
      </label>
      {kind === 'promotion' && (
        <Panel tone="note">Promotions are labelled, limited to one every {FORUM_LIMITS.promotionEveryDays} days, and must state the price honestly (principle 3).</Panel>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn-primary" disabled={create.isPending}>Post</button>
        <button type="button" className="btn-subtle" onClick={onDone}>Cancel</button>
      </div>
      <ErrorNote error={pr.visibleError(create.error)} />
      {pr.asking && (
        <PrinciplesDialog action="Accept and post" busy={create.isPending} onClose={() => pr.setAsking(false)} onAccept={(v) => { pr.setAsking(false); create.mutate(v); }} />
      )}
    </form>
  );
}

/** CH13: the moderators' queue of reported posts and replies. */
function ReportsQueue({ slug }: { slug: string }) {
  const q = useQuery({ queryKey: ['chapters', 'reports', slug], queryFn: () => api.chapterReports(slug).then((r) => r.reports) });
  if (q.isLoading) return <Loading count={1} />;
  return (
    <div className="card space-y-3 border-l-4 border-l-[var(--lz-removed-fg)]">
      <h3 className="flex items-center gap-2 font-semibold text-ink"><Icon d={ICONS.flag} className="h-4 w-4" />Reported by members</h3>
      {q.data?.length ? (
        <ul className="divide-y divide-line">
          {q.data.map((r) => (
            <li key={`${r.entityType}-${r.entityId}`} className="space-y-1 py-2.5 text-sm">
              <Link className="font-semibold text-brand-700 hover:underline" to={`/chapters/${slug}/posts/${r.postId}`}>
                {r.entityType === 'reply' ? `A reply on “${r.postTitle}”` : r.postTitle}
              </Link>
              <p className="line-clamp-2 text-muted">{r.excerpt}</p>
              <p className="text-xs text-subtle">
                {r.reportCount} {r.reportCount === 1 ? 'report' : 'reports'}: {r.reasons.map((x) => REPORT_REASON_LABELS[x]).join(', ')}
                {r.notes.length > 0 && <> · “{r.notes.join('”, “')}”</>}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-subtle">Nothing waiting. Thank you for keeping the chapter safe.</p>
      )}
      <ErrorNote error={q.error} />
    </div>
  );
}

// ── Post page (/chapters/:slug/posts/:id) ───────────────────────────────────

export function PostPage() {
  const { slug = '', id = '' } = useParams();
  const { data: me } = useMe();
  const q = useQuery({ queryKey: ['chapters', 'post', id, me?.id ?? null], queryFn: () => api.post(id).then((r) => r.post), retry: false });
  const p = q.data;

  if (q.isLoading) return <Loading />;
  if (!p) {
    const membersOnly = q.error instanceof ApiError && q.error.code === 'members_only';
    return (
      <div className="space-y-4">
        {membersOnly ? <Panel tone="note">This post is in a chapter forum. Join the chapter to read it.</Panel> : <ErrorNote error={q.error} />}
        <Link className="text-brand-700" to={`/chapters/${slug}`}>Back to the chapter</Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        crumbs={[{ label: 'Chapters', to: '/chapters' }, { label: p.chapter.name, to: `/chapters/${p.chapter.slug}` }, { label: POST_KIND_LABELS[p.kind] }]}
        title={p.title}
        byline={<AuthorLine author={p.author} at={p.createdAt} anonymous={p.anonymous} />}
      />
      <article className="card space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <KindPill kind={p.kind} />
          {p.hidden && <span className="lozenge lz-removed">Hidden by moderators</span>}
          {(p.openReports ?? 0) > 0 && <span className="lozenge lz-removed">{p.openReports} open {p.openReports === 1 ? 'report' : 'reports'}</span>}
        </div>
        <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-ink">{p.body}</p>
        <ItemTools post={p} hidden={p.hidden} openReports={p.openReports} reportedByMe={p.reportedByMe} mine={p.author.isMe} authorId={p.author.userId} authorName={p.author.name} />
      </article>
      {p.help && <HelpPanel post={p} />}
      {p.kind === 'referral' && <PostReferral postId={p.id} />}

      <SectionHeading>{p.replyCount} {p.replyCount === 1 ? 'reply' : 'replies'}</SectionHeading>
      {p.replies.length ? (
        <ul className="space-y-3">
          {p.replies.map((r) => <ReplyCard key={r.id} post={p} reply={r} canApply={!!me?.roles.includes('seeker')} />)}
        </ul>
      ) : (
        <Empty>No replies yet.</Empty>
      )}
      {p.canReply ? (
        <ReplyComposer post={p} />
      ) : p.suspended ? (
        <Panel tone="note">A facilitator has suspended you from writing in this forum. You can still read it.</Panel>
      ) : (
        !p.hidden && <Panel tone="note">Replies are closed while the chapter is paused.</Panel>
      )}
    </div>
  );
}

function ReplyCard({ post, reply: r, canApply }: { post: PostDetail; reply: ForumReply; canApply: boolean }) {
  return (
    <li className={`card space-y-2 ${r.hidden ? 'opacity-70' : ''}`}>
      <div className="flex flex-wrap items-center gap-2">
        <AuthorLine author={r.author} at={r.createdAt} anonymous={r.anonymous} />
        {r.helpful && <span className="lozenge lz-success">Helpful</span>}
        {r.hidden && <span className="lozenge lz-removed">Hidden</span>}
        {(r.openReports ?? 0) > 0 && <span className="lozenge lz-removed">{r.openReports} reported</span>}
        {post.canMarkHelpful && !r.helpful && !r.author.isMe && !r.hidden && <MarkHelpful postId={post.id} replyId={r.id} />}
      </div>
      <p className="whitespace-pre-wrap text-sm text-ink">{r.body}</p>
      {r.service && <SuggestedService post={post} service={r.service} status={r.myEnrollmentStatus} canApply={canApply} />}
      <ItemTools post={post} replyId={r.id} hidden={r.hidden} openReports={r.openReports} reportedByMe={r.reportedByMe} mine={r.author.isMe} authorId={r.author.userId} authorName={r.author.name} />
    </li>
  );
}

/** CH9: a suggested service with one-click apply (the existing FL3 enrol endpoint). */
function SuggestedService({ post, service: s, status, canApply }: { post: PostDetail; service: ServiceSummary; status: string | null; canApply: boolean }) {
  const qc = useQueryClient();
  const apply = useMutation({
    mutationFn: () => api.enroll(s.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['chapters', 'post', post.id] });
      qc.invalidateQueries({ queryKey: ['me'] });
    },
  });
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-line bg-raised/50 p-3">
      <TypeTile type={s.serviceType} size="sm" />
      <Link to={`/services/${s.id}`} className="min-w-0 flex-1">
        <span className="overline block">Suggested {SERVICE_TYPE_LABELS[s.serviceType].toLowerCase()}</span>
        <span className="block truncate text-sm font-semibold text-ink hover:text-brand-700">{s.title}</span>
      </Link>
      <CostPill s={s} />
      {status && status !== 'recommended' ? (
        <StatusBadge status={status} />
      ) : canApply ? (
        <button className="btn-primary btn-sm" disabled={apply.isPending} onClick={() => apply.mutate()}>Apply</button>
      ) : (
        <Link className="btn-subtle btn-sm" to={`/services/${s.id}`}>View</Link>
      )}
      <div className="basis-full empty:hidden"><ErrorNote error={apply.error} /></div>
    </div>
  );
}

function ReplyComposer({ post }: { post: PostDetail }) {
  const qc = useQueryClient();
  const [body, setBody] = useState('');
  const [anonymous, setAnonymous] = useState(false);
  const [serviceId, setServiceId] = useState('');
  const [suggesting, setSuggesting] = useState(false);
  const pr = usePrinciplesRetry();
  const send = useMutation({
    mutationFn: (version?: number) => api.replyToPost(post.id, { body, anonymous, serviceId: serviceId || null, acceptPrinciplesVersion: version }),
    onSuccess: ({ post: updated }) => {
      qc.setQueriesData({ queryKey: ['chapters', 'post', post.id] }, updated);
      qc.invalidateQueries({ queryKey: ['chapters'] });
      setBody('');
      setServiceId('');
      setSuggesting(false);
    },
    onError: pr.onError,
  });
  return (
    <form className="card space-y-3" onSubmit={(e) => { e.preventDefault(); send.mutate(undefined); }}>
      <label className="label" htmlFor="reply-body">Your reply</label>
      <textarea id="reply-body" className="input min-h-24" required minLength={2} maxLength={3000} value={body} onChange={(e) => setBody(e.target.value)} />
      {suggesting ? (
        <ServicePicker chapterSlug={post.chapter.slug} value={serviceId} onChange={setServiceId} onClose={() => { setSuggesting(false); setServiceId(''); }} />
      ) : (
        <button type="button" className="btn-subtle btn-sm" onClick={() => setSuggesting(true)}>
          <Icon d={ICONS.services} className="h-3.5 w-3.5" />Suggest a service
        </button>
      )}
      <label className="flex items-center gap-2 text-sm text-ink">
        <input type="checkbox" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} />
        Reply anonymously
      </label>
      <button className="btn-primary" disabled={send.isPending || !body.trim()}>Reply</button>
      <ErrorNote error={pr.visibleError(send.error)} />
      {pr.asking && (
        <PrinciplesDialog action="Accept and reply" busy={send.isPending} onClose={() => pr.setAsking(false)} onAccept={(v) => { pr.setAsking(false); send.mutate(v); }} />
      )}
    </form>
  );
}

/** Pick from this chapter's services, or search the whole published catalogue. */
function ServicePicker({ chapterSlug, value, onChange, onClose }: { chapterSlug: string; value: string; onChange: (id: string) => void; onClose: () => void }) {
  const [q, setQ] = useState('');
  const chapter = useQuery({ queryKey: ['chapters', 'one-services', chapterSlug], queryFn: () => api.chapter(chapterSlug).then((r) => r.chapter.services) });
  const search = useQuery({ queryKey: ['services', 'search', q], queryFn: () => api.services({ q }).then((r) => r.services.slice(0, 20)), enabled: q.trim().length >= 2 });
  const options = q.trim().length >= 2 ? (search.data ?? []) : (chapter.data ?? []);
  return (
    <div className="space-y-2 rounded-lg border border-line p-3">
      <div className="flex items-center gap-2">
        <input className="input" placeholder="Search all services, or pick one from this chapter" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search services" />
        <button type="button" className="btn-subtle btn-sm" onClick={onClose}>Remove</button>
      </div>
      <select className="input" value={value} onChange={(e) => onChange(e.target.value)} aria-label="Suggested service">
        <option value="">Choose a service…</option>
        {options.map((s) => <option key={s.id} value={s.id}>{SERVICE_TYPE_LABELS[s.serviceType]}: {s.title}</option>)}
      </select>
    </div>
  );
}

/** Report (members) and hide / restore / dismiss (moderators). CH13. */
function ItemTools({ post, replyId, hidden, openReports, reportedByMe, mine, authorId, authorName }: {
  post: PostDetail; replyId?: string; hidden: boolean; openReports: number | null; reportedByMe: boolean; mine: boolean;
  authorId?: string | null; authorName?: string;
}) {
  const qc = useQueryClient();
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState<ReportReason>('spam');
  const [note, setNote] = useState('');
  const done = (updated: PostDetail) => {
    qc.setQueriesData({ queryKey: ['chapters', 'post', post.id] }, updated);
    qc.invalidateQueries({ queryKey: ['chapters'] });
  };
  const report = useMutation({
    mutationFn: () => api.reportContent(post.id, { reason, note: note.trim() || null }, replyId),
    onSuccess: (r) => { setReporting(false); done(r.post); },
  });
  const moderate = useMutation({
    mutationFn: (action: ModerationAction) => api.moderateContent(post.id, action, replyId),
    onSuccess: (r) => done(r.post),
  });
  const what = replyId ? 'reply' : 'post';

  return (
    <div className="space-y-2 border-t border-line pt-2">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        {!mine && (reportedByMe ? (
          <span className="text-subtle">You reported this {what}. The chapter team will look at it.</span>
        ) : (
          <button className="flex items-center gap-1 text-subtle hover:text-ink" onClick={() => setReporting((v) => !v)}>
            <Icon d={ICONS.flag} className="h-3.5 w-3.5" />Report
          </button>
        ))}
        {post.canSuspend && authorId && !mine && <SuspendButton slug={post.chapter.slug} userId={authorId} name={authorName ?? 'this member'} />}
        {post.canModerate && (
          <span className="ml-auto flex flex-wrap gap-1.5">
            {hidden ? (
              <button className="btn-subtle btn-sm" disabled={moderate.isPending} onClick={() => moderate.mutate('restore')}>Restore</button>
            ) : (
              <button className="btn-subtle btn-sm" disabled={moderate.isPending} onClick={() => moderate.mutate('hide')}>Hide {what}</button>
            )}
            {(openReports ?? 0) > 0 && (
              <button className="btn-subtle btn-sm" disabled={moderate.isPending} onClick={() => moderate.mutate('dismiss')}>Keep, dismiss reports</button>
            )}
          </span>
        )}
      </div>
      {reporting && (
        <div className="grid gap-2 sm:grid-cols-[auto_1fr_auto]">
          <select className="input w-auto" value={reason} onChange={(e) => setReason(e.target.value as ReportReason)} aria-label="Reason">
            {REPORT_REASONS.map((r) => <option key={r} value={r}>{REPORT_REASON_LABELS[r]}</option>)}
          </select>
          <input className="input" placeholder="Anything the chapter team should know (optional)" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
          <button className="btn-primary btn-sm" disabled={report.isPending} onClick={() => report.mutate()}>Send report</button>
        </div>
      )}
      <ErrorNote error={report.error ?? moderate.error} />
    </div>
  );
}

// ── Help requests (CH8, FL8) ────────────────────────────────────────────────

const HELP_ACTION_LABEL: Record<string, string> = { triaged: 'Triage', resolved: 'Mark resolved', closed: 'Close request', open: 'Reopen' };

/** Status, triage result and the FL8 buttons the caller may press (from nextStates, never hard-coded). */
function HelpPanel({ post: p }: { post: PostDetail }) {
  const h = p.help!;
  const qc = useQueryClient();
  const [triaging, setTriaging] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: ['chapters'] });
  const move = useMutation({ mutationFn: (to: string) => api.transition('help', p.id, to), onSuccess: refresh });
  const targets = [...new Set(h.myActors.flatMap((a) => nextStates(HELP_FLOW, h.status, a)))];
  // The people who may triage may also re-assign while it is triaged.
  const canReassign = h.status === 'triaged' && h.myActors.some((a) => canTransition(HELP_FLOW, 'open', 'triaged', a));
  return (
    <section className="card space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="flex items-center gap-2 font-semibold text-ink"><Icon d={ICONS.hand} className="h-4 w-4 text-brand-700" />Help request</h2>
        <StatusBadge status={h.status} />
        {h.problemType && <span className="chip">{PROBLEM_TYPE_LABELS[h.problemType]}</span>}
      </div>
      <p className="text-sm text-muted">
        {h.status === 'open' && 'Waiting for the chapter team to understand what is really in the way.'}
        {h.status === 'triaged' && h.assignee && <>Taken on by <strong className="text-ink">{h.assignee.name}</strong>{h.triagedAt ? ` (${timeAgo(h.triagedAt)})` : ''}.</>}
        {h.playbookStep && (
          <span className="mt-1 block">
            Suggested step:{' '}
            <Link className="font-semibold text-brand-700 hover:underline" to={`/chapters/${p.chapter.slug}/playbook#step-${h.playbookStep.id}`}>
              {h.playbookStep.number}. {h.playbookStep.title}
            </Link>
          </span>
        )}
        {h.status === 'resolved' && 'Resolved. The author can reopen it if the problem comes back.'}
        {h.status === 'closed' && 'Closed.'}
      </p>
      {(targets.length > 0 || canReassign) && (
        <div className="flex flex-wrap gap-2">
          {targets.map((to) => (
            <button
              key={to}
              className={to === 'triaged' || to === 'resolved' ? 'btn-primary btn-sm' : 'btn-subtle btn-sm'}
              disabled={move.isPending}
              onClick={() => (to === 'triaged' ? setTriaging(true) : move.mutate(to))}
            >
              {HELP_ACTION_LABEL[to] ?? stateLabel(to)}
            </button>
          ))}
          {canReassign && <button className="btn-subtle btn-sm" onClick={() => setTriaging(true)}>Re-assign</button>}
        </div>
      )}
      <ErrorNote error={move.error} />
      {triaging && <TriageForm post={p} onDone={() => { setTriaging(false); refresh(); }} onCancel={() => setTriaging(false)} />}
    </section>
  );
}

function TriageForm({ post: p, onDone, onCancel }: { post: PostDetail; onDone: () => void; onCancel: () => void }) {
  const qc = useQueryClient();
  const chapter = useQuery({ queryKey: ['chapters', 'one', p.chapter.slug, 'team'], queryFn: () => api.chapter(p.chapter.slug).then((r) => r.chapter) });
  const leads = (chapter.data?.team ?? []).filter((m) => m.role === 'lead' || m.role === 'co_lead');
  const [problemType, setProblemType] = useState<ProblemType>(p.help?.problemType ?? 'job_search');
  const [assigneeId, setAssigneeId] = useState(p.help?.assignee?.userId ?? '');
  const [note, setNote] = useState('');
  const [stepId, setStepId] = useState(p.help?.playbookStep?.id ?? '');
  const playbook = usePlaybook(p.chapter.slug);
  const save = useMutation({
    mutationFn: () => api.triageHelp(p.id, { problemType, assigneeId, note: note.trim() || null, playbookStepId: stepId || null }),
    onSuccess: ({ post }) => {
      qc.setQueriesData({ queryKey: ['chapters', 'post', p.id] }, post);
      onDone();
    },
  });
  return (
    <form className="grid gap-3 rounded-lg border border-line p-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <div>
        <label className="label" htmlFor="tri-problem">What is really in the way?</label>
        <select id="tri-problem" className="input" value={problemType} onChange={(e) => setProblemType(e.target.value as ProblemType)}>
          {PROBLEM_TYPES.map((t) => <option key={t} value={t}>{PROBLEM_TYPE_LABELS[t]}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="tri-assignee">Who takes it on</label>
        <select id="tri-assignee" className="input" required value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}>
          <option value="">Choose a lead or co-lead...</option>
          {leads.map((m) => <option key={m.userId} value={m.userId}>{m.name} · {CHAPTER_ROLE_LABELS[m.role]}{m.focus ? ` (${m.focus})` : ''}</option>)}
        </select>
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor="tri-step">Point them to a playbook step (optional)</label>
        <select id="tri-step" className="input" value={stepId} onChange={(e) => setStepId(e.target.value)}>
          <option value="">No step</option>
          {(playbook.data?.steps ?? []).map((s, i) => <option key={s.id} value={s.id}>{i + 1}. {s.title}</option>)}
        </select>
      </div>
      <input className="input sm:col-span-2" placeholder="Note for the team (optional, kept in the history)" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="flex gap-2 sm:col-span-2">
        <button className="btn-primary btn-sm" disabled={save.isPending || !assigneeId}>Save triage</button>
        <button type="button" className="btn-subtle btn-sm" onClick={onCancel}>Cancel</button>
      </div>
      <div className="sm:col-span-2"><ErrorNote error={save.error} /></div>
    </form>
  );
}

/** CH11: the chapter team's help desk: numbers, what is assigned to me, the queue, unanswered posts. */
function HelpDesk({ slug }: { slug: string }) {
  const [open, setOpen] = useState(true);
  const q = useQuery({ queryKey: ['chapters', 'dashboard', slug], queryFn: () => api.chapterDashboard(slug).then((r) => r.dashboard) });
  const d = q.data;
  return (
    <div className="space-y-3 rounded-xl border border-line bg-raised/40 p-4">
      <div className="flex items-center gap-2">
        <h3 className="flex items-center gap-2 font-semibold text-ink"><Icon d={ICONS.hand} className="h-4 w-4 text-brand-700" />Help desk</h3>
        <span className="text-xs text-subtle">Chapter team and facilitators only</span>
        <button className="btn-subtle btn-sm ml-auto" aria-expanded={open} onClick={() => setOpen((v) => !v)}>{open ? 'Hide' : 'Show'}</button>
      </div>
      {open && (q.isLoading ? <Loading count={1} /> : d ? (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatTile label="Waiting for triage" value={d.help.byStatus.open} icon={ICONS.inbox} index={0} />
            <StatTile label="Being helped" value={d.help.byStatus.triaged} icon={ICONS.hand} index={1} />
            <StatTile label="Resolved" value={d.help.byStatus.resolved} icon={ICONS.check} index={2} />
            <StatTile label="New members (7 days)" value={d.newMembers7d} icon={ICONS.users} caption={`${d.memberCount} in total`} index={3} />
          </div>
          {d.help.byStatus.triaged > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-subtle">Being helped, by problem:</span>
              {PROBLEM_TYPES.filter((t) => d.help.activeByProblem[t] > 0).map((t) => (
                <span key={t} className="chip">{PROBLEM_TYPE_LABELS[t]} · {d.help.activeByProblem[t]}</span>
              ))}
            </div>
          )}
          <DeskList title="Assigned to you" posts={d.assignedToMe} empty={null} />
          <DeskList title="Help requests to look at" posts={d.queue} empty="No open help requests. Nice work." />
          <DeskList title="Posts nobody has answered yet" posts={d.unanswered} empty={null} />
        </>
      ) : <ErrorNote error={q.error} />)}
    </div>
  );
}

function DeskList({ title, posts, empty }: { title: string; posts: PostSummary[]; empty: string | null }) {
  if (!posts.length && !empty) return null;
  return (
    <div>
      <p className="overline mb-1.5">{title} {posts.length > 0 && `(${posts.length})`}</p>
      {posts.length ? (
        <ul className="card divide-y divide-line p-0">
          {posts.map((p) => <PostRow key={p.id} post={p} />)}
        </ul>
      ) : (
        <p className="text-sm text-subtle">{empty}</p>
      )}
    </div>
  );
}

/** CH6 / RC1: the post's author thanks a reply; it earns points when recognition is on. */
function MarkHelpful({ postId, replyId }: { postId: string; replyId: string }) {
  const qc = useQueryClient();
  const mark = useMutation({
    mutationFn: () => api.markHelpful(postId, replyId),
    onSuccess: ({ post }) => {
      qc.setQueriesData({ queryKey: ['chapters', 'post', postId] }, post);
      qc.invalidateQueries({ queryKey: ['recognition'] });
    },
  });
  return (
    <span className="ml-auto flex items-center gap-2">
      <ErrorNote error={mark.error} />
      <button className="flex items-center gap-1 text-xs text-brand-700 hover:underline" disabled={mark.isPending} onClick={() => mark.mutate()} title="Tell them this helped">
        <Icon d={ICONS.check} className="h-3.5 w-3.5" />Mark helpful
      </button>
    </span>
  );
}

// ── Forum suspensions (CH13, ADR-026) ───────────────────────────────────────

function SuspendedNotice({ s }: { s: { reason: string; endsAt: string | null; allChapters: boolean } }) {
  const reason = REPORT_REASON_LABELS[s.reason as ReportReason] ?? s.reason;
  return (
    <Panel tone="note">
      A facilitator has suspended you from writing in {s.allChapters ? 'chapter forums' : 'this forum'} ({reason.toLowerCase()})
      {s.endsAt ? ` until ${new Date(s.endsAt.replace(' ', 'T') + 'Z').toLocaleString()}` : ' until they lift it'}. You can still read.
    </Panel>
  );
}

/** Facilitators: active suspensions covering this chapter, with Lift. */
function SuspensionsList({ slug }: { slug: string }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['chapters', 'suspensions', slug], queryFn: () => api.chapterSuspensions(slug).then((r) => r.suspensions) });
  const lift = useMutation({
    mutationFn: (id: string) => api.liftSuspension(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['chapters'] }),
  });
  if (!q.data?.length) return null;
  return (
    <div className="card space-y-2 border-l-4 border-l-[var(--lz-moved-fg)]">
      <h3 className="font-semibold text-ink">Suspended from writing</h3>
      <ul className="divide-y divide-line text-sm">
        {q.data.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center gap-2 py-2">
            <span className="min-w-0 flex-1">
              <span className="font-semibold text-ink">{s.user.name}</span>
              <span className="block text-xs text-subtle">
                {s.chapter ? s.chapter.name : 'All chapters'} · {REPORT_REASON_LABELS[s.reason]} · {s.endsAt ? `until ${s.endsAt.slice(0, 16)} UTC` : 'until lifted'} · by {s.createdBy}
                {s.note ? ` · “${s.note}”` : ''}
              </span>
            </span>
            <button className="btn-subtle btn-sm" disabled={lift.isPending} onClick={() => lift.mutate(s.id)}>Lift</button>
          </li>
        ))}
      </ul>
      <ErrorNote error={lift.error} />
    </div>
  );
}

const SUSPEND_DAYS: { label: string; days: number | null }[] = [
  { label: '1 day', days: 1 },
  { label: '7 days', days: 7 },
  { label: '30 days', days: 30 },
  { label: '90 days', days: 90 },
  { label: 'Until I lift it', days: null },
];

/** Facilitators: suspend a member from writing in this chapter's forum (or all chapters). */
export function SuspendButton({ slug, userId, name }: { slug: string; userId: string; name: string }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ReportReason>('spam');
  const [daysIdx, setDaysIdx] = useState(1);
  const [note, setNote] = useState('');
  const [allChapters, setAllChapters] = useState(false);
  const [hideContent, setHideContent] = useState(false);
  const save = useMutation({
    mutationFn: () => api.suspendMember(slug, { userId, reason, note: note.trim() || null, days: SUSPEND_DAYS[daysIdx]!.days, allChapters, hideContent }),
    onSuccess: () => {
      setOpen(false);
      qc.invalidateQueries({ queryKey: ['chapters'] });
    },
  });
  if (!open) {
    return <button className="text-xs text-subtle hover:text-ink" onClick={() => setOpen(true)}>Suspend {name}</button>;
  }
  return (
    <div className="basis-full space-y-2 rounded-lg border border-line bg-raised/50 p-3 text-sm">
      <p className="font-semibold text-ink">Suspend {name} from writing</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <select className="input" aria-label="Reason" value={reason} onChange={(e) => setReason(e.target.value as ReportReason)}>
          {REPORT_REASONS.map((r) => <option key={r} value={r}>{REPORT_REASON_LABELS[r]}</option>)}
        </select>
        <select className="input" aria-label="How long" value={daysIdx} onChange={(e) => setDaysIdx(Number(e.target.value))}>
          {SUSPEND_DAYS.map((d, i) => <option key={d.label} value={i}>{d.label}</option>)}
        </select>
        <input className="input sm:col-span-2" placeholder="Note for the record (optional)" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      <label className="flex items-center gap-2"><input type="checkbox" checked={hideContent} onChange={(e) => setHideContent(e.target.checked)} />Also hide their posts and replies here</label>
      <label className="flex items-center gap-2"><input type="checkbox" checked={allChapters} onChange={(e) => setAllChapters(e.target.checked)} />All chapters (needs an all-industry facilitator)</label>
      <p className="text-xs text-subtle">They can still read. Lifting it later does not restore hidden posts.</p>
      <div className="flex gap-2">
        <button className="btn-primary btn-sm" disabled={save.isPending} onClick={() => save.mutate()}>Suspend</button>
        <button className="btn-subtle btn-sm" onClick={() => setOpen(false)}>Cancel</button>
      </div>
      <ErrorNote error={save.error} />
    </div>
  );
}
