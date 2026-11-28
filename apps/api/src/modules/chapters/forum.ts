/**
 * Chapter forum routes (ADR-022). Chapter-scoped routes are registered on the chapters app
 * (/api/chapters/:slug/posts, /api/chapters/:slug/reports); post routes are mounted at
 * /api/posts. Both are guarded by the `chapters` module. Help requests (FL8) are `help` posts:
 * they start `open`, triage goes through POST /api/posts/:id/triage, every other move through
 * the generic flow endpoint (ADR-023).
 *
 * @feature CH6 CH7 CH8 CH9 CH11 CH13 RC1
 */
import { Hono } from 'hono';
import {
  FORUM_LIMITS,
  HELP_FLOW,
  TriageSchema,
  canTransition,
  ModerateSchema,
  NewPostSchema,
  NewReplySchema,
  POST_KINDS,
  ReportSchema,
  decodeCursor,
  type ModerationAction,
  type PostKind,
} from '@bridge/shared';
import type { AppEnv, Env, SessionUser } from '../../env';
import { HttpError, body, newId, requireUser } from '../../lib/http';
import {
  chapterDashboard,
  enforceDailyCap,
  enforcePromotionLimit,
  forumAccess,
  getPostDetail,
  helpActors,
  listPosts,
  listReports,
  postRow,
  requirePost,
  requireRead,
  type ForumAccess,
} from './forum-repo';
import { recordTransition } from '../../lib/transitions';
import { award } from '../recognition/awards';
import { chapterRow, ensurePrinciplesAccepted, memberRole } from './repo';

async function accessForSlug(env: Env, slug: string, user: SessionUser | null): Promise<ForumAccess> {
  const row = await chapterRow(env, slug);
  // Proposed or declined chapters have no forum; treat them as unknown here.
  if (!row || !['active', 'paused', 'archived'].includes(String(row.status))) {
    throw new HttpError(404, 'not_found', 'Chapter not found');
  }
  return forumAccess(env, row, user);
}

/** The post row plus the caller's access to its chapter; 404 when the caller may not see it. */
async function accessForPost(env: Env, postId: string, user: SessionUser | null) {
  const post = await postRow(env, postId);
  if (!post) throw new HttpError(404, 'not_found', 'Post not found');
  const access = await accessForSlug(env, String(post.chapter_slug), user);
  requireRead(access);
  if (post.hidden_at !== null && !access.canModerate && post.author_id !== access.userId) {
    throw new HttpError(404, 'not_found', 'Post not found');
  }
  return { post, access };
}

async function detailOr404(env: Env, access: ForumAccess, postId: string) {
  const post = await getPostDetail(env, access, postId);
  if (!post) throw new HttpError(404, 'not_found', 'Post not found');
  return post;
}

// ── /api/chapters/:slug/posts and /reports ──────────────────────────────────

export function registerChapterForum(app: Hono<AppEnv>) {
  app.get('/:slug/posts', async (c) => {
    const access = await accessForSlug(c.env, c.req.param('slug'), c.get('user'));
    requireRead(access);
    const kind = c.req.query('kind');
    if (kind && !(POST_KINDS as readonly string[]).includes(kind)) throw new HttpError(422, 'invalid', 'kind: unknown post kind');
    const cursorParam = c.req.query('cursor');
    const cursor = decodeCursor(cursorParam);
    if (cursorParam && !cursor) throw new HttpError(422, 'invalid', 'cursor: not a valid cursor');
    const asked = Number(c.req.query('limit') ?? FORUM_LIMITS.pageSize);
    const limit = Number.isFinite(asked) ? Math.min(Math.max(Math.trunc(asked), 1), FORUM_LIMITS.maxPageSize) : FORUM_LIMITS.pageSize;
    return c.json(await listPosts(c.env, access, { kind: kind as PostKind | undefined, cursor, limit }));
  });

  app.post('/:slug/posts', async (c) => {
    const user = requireUser(c);
    const input = await body(c, NewPostSchema);
    const access = await accessForSlug(c.env, c.req.param('slug'), user);
    requirePost(access);
    await ensurePrinciplesAccepted(c.env, user.id, input.acceptPrinciplesVersion);
    await enforceDailyCap(c.env, 'posts', user.id, FORUM_LIMITS.postsPerDay);
    if (input.kind === 'promotion') await enforcePromotionLimit(c.env, access.chapter.id, user.id);
    const id = newId('po');
    // A help request starts in FL8's initial state; every later move goes through recordTransition.
    const helpStatus = input.kind === 'help' ? HELP_FLOW.initial : null;
    await c.env.DB.prepare('INSERT INTO posts (id, chapter_id, author_id, kind, title, body, anonymous, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(id, access.chapter.id, user.id, input.kind, input.title, input.body, input.anonymous ? 1 : 0, helpStatus)
      .run();
    return c.json({ post: await detailOr404(c.env, access, id) }, 201);
  });

  /** CH13: open reports for the chapter's moderators. */
  app.get('/:slug/reports', async (c) => {
    requireUser(c);
    const access = await accessForSlug(c.env, c.req.param('slug'), c.get('user'));
    if (!access.canModerate) throw new HttpError(403, 'forbidden', 'Only chapter leads and facilitators see reports');
    return c.json({ reports: await listReports(c.env, access.chapter.id) });
  });

  /** CH11: help desk numbers and queues for the chapter team. */
  app.get('/:slug/dashboard', async (c) => {
    requireUser(c);
    const access = await accessForSlug(c.env, c.req.param('slug'), c.get('user'));
    if (!access.isTeam) throw new HttpError(403, 'forbidden', 'Only the chapter team and facilitators see the dashboard');
    return c.json({ dashboard: await chapterDashboard(c.env, access) });
  });
}

// ── /api/posts ──────────────────────────────────────────────────────────────

export const posts = new Hono<AppEnv>();

posts.get('/:id', async (c) => {
  const { access } = await accessForPost(c.env, c.req.param('id'), c.get('user'));
  return c.json({ post: await detailOr404(c.env, access, c.req.param('id')) });
});

/** CH6 reply; CH9 optional suggested service. */
posts.post('/:id/replies', async (c) => {
  const user = requireUser(c);
  const input = await body(c, NewReplySchema);
  const { post, access } = await accessForPost(c.env, c.req.param('id'), user);
  requirePost(access);
  if (post.hidden_at !== null) throw new HttpError(409, 'post_hidden', 'This post is hidden, so it cannot take replies');
  await ensurePrinciplesAccepted(c.env, user.id, input.acceptPrinciplesVersion);
  await enforceDailyCap(c.env, 'post_replies', user.id, FORUM_LIMITS.repliesPerDay);
  if (input.serviceId) {
    const ok = await c.env.DB.prepare("SELECT 1 FROM services WHERE id = ? AND status = 'published'").bind(input.serviceId).first();
    if (!ok) throw new HttpError(422, 'invalid', 'serviceId: choose a published service');
  }
  const id = newId('re');
  await c.env.DB.batch([
    c.env.DB.prepare('INSERT INTO post_replies (id, post_id, author_id, body, anonymous, service_id) VALUES (?, ?, ?, ?, ?, ?)').bind(
      id,
      post.id,
      user.id,
      input.body,
      input.anonymous ? 1 : 0,
      input.serviceId,
    ),
    c.env.DB.prepare("UPDATE posts SET reply_count = reply_count + 1, last_activity_at = datetime('now') WHERE id = ?").bind(post.id),
  ]);
  return c.json({ post: await detailOr404(c.env, access, String(post.id)) }, 201);
});

// ── Help requests (CH8, FL8) ────────────────────────────────────────────────

/**
 * Triage: `open -> triaged` with a problem type and a lead or co-lead to take it on. While
 * `triaged`, the same people may re-assign (no state change, but an audit row).
 */
posts.post('/:id/triage', async (c) => {
  const user = requireUser(c);
  const input = await body(c, TriageSchema);
  const { post, access } = await accessForPost(c.env, c.req.param('id'), user);
  if (post.kind !== 'help' || !post.status) throw new HttpError(409, 'not_help', 'Only help requests are triaged');
  const actors = helpActors(post.author_id, access);
  if (!actors.some((a) => canTransition(HELP_FLOW, 'open', 'triaged', a))) {
    throw new HttpError(403, 'forbidden', 'Only the triage panel, chapter leads and facilitators triage help requests');
  }
  const assigneeRole = await memberRole(c.env, access.chapter.id, input.assigneeId);
  if (assigneeRole !== 'lead' && assigneeRole !== 'co_lead') {
    throw new HttpError(422, 'invalid', 'assigneeId: choose a lead or co-lead of this chapter');
  }
  const fields = { problem_type: input.problemType, assignee_id: input.assigneeId, triaged_by: user.id };
  if (post.status === 'open') {
    await recordTransition(c.env, {
      flow: HELP_FLOW,
      table: 'posts',
      id: String(post.id),
      from: 'open',
      to: 'triaged',
      actorId: user.id,
      note: input.note,
      extraSql: { triaged_at: "datetime('now')" },
      extraValues: fields,
    });
  } else if (post.status === 'triaged') {
    await c.env.DB.batch([
      c.env.DB.prepare(
        "UPDATE posts SET problem_type = ?, assignee_id = ?, triaged_by = ?, triaged_at = datetime('now') WHERE id = ? AND status = 'triaged'",
      ).bind(fields.problem_type, fields.assignee_id, fields.triaged_by, post.id),
      c.env.DB.prepare(
        "INSERT INTO audit_log (actor_id, flow, entity_id, from_state, to_state, note) VALUES (?, ?, ?, 'triaged', 'triaged', ?)",
      ).bind(user.id, HELP_FLOW.id, post.id, input.note ?? 'reassigned'),
    ]);
  } else {
    throw new HttpError(409, 'bad_transition', `help: a ${post.status} request cannot be triaged; reopen it first`);
  }
  return c.json({ post: await detailOr404(c.env, access, String(post.id)) });
});

// ── Helpful replies (CH6; RC1 points when recognition is on, ADR-025) ───────

/** The post's author marks someone else's reply helpful. Once only; cannot be undone. */
posts.post('/:id/replies/:replyId/helpful', async (c) => {
  const user = requireUser(c);
  const { post, access } = await accessForPost(c.env, c.req.param('id'), user);
  if (post.author_id !== user.id) throw new HttpError(403, 'forbidden', 'Only the person who posted can mark a reply helpful');
  const reply = await c.env.DB.prepare('SELECT id, author_id, anonymous, hidden_at FROM post_replies WHERE id = ? AND post_id = ?')
    .bind(c.req.param('replyId'), post.id)
    .first<{ id: string; author_id: string; anonymous: number; hidden_at: string | null }>();
  if (!reply || reply.hidden_at !== null) throw new HttpError(404, 'not_found', 'Reply not found');
  if (reply.author_id === user.id) throw new HttpError(409, 'own_content', 'You cannot mark your own reply helpful');
  await c.env.DB.prepare("UPDATE post_replies SET helpful_at = datetime('now') WHERE id = ? AND helpful_at IS NULL").bind(reply.id).run();
  // Anonymous replies earn points off the chapter board, so the board cannot reveal who wrote them.
  await award(c.env, {
    userId: reply.author_id,
    rule: 'helpful_reply',
    entityType: 'reply',
    entityId: reply.id,
    chapterId: Number(reply.anonymous) === 1 ? null : String(post.chapter_id),
  });
  return c.json({ post: await detailOr404(c.env, access, String(post.id)) });
});

// ── Reports and moderation (CH13) ───────────────────────────────────────────

type Entity = { type: 'post' | 'reply'; id: string; authorId: string; hidden: boolean; postId: string };

async function entityFor(env: Env, access: ForumAccess, postId: string, replyId?: string): Promise<Entity> {
  if (!replyId) {
    const p = await env.DB.prepare('SELECT id, author_id, hidden_at FROM posts WHERE id = ?').bind(postId).first<Record<string, unknown>>();
    if (!p) throw new HttpError(404, 'not_found', 'Post not found');
    return { type: 'post', id: postId, authorId: String(p.author_id), hidden: p.hidden_at !== null, postId };
  }
  const r = await env.DB.prepare('SELECT id, author_id, hidden_at FROM post_replies WHERE id = ? AND post_id = ?')
    .bind(replyId, postId)
    .first<Record<string, unknown>>();
  if (!r || (r.hidden_at !== null && !access.canModerate && r.author_id !== access.userId)) {
    throw new HttpError(404, 'not_found', 'Reply not found');
  }
  return { type: 'reply', id: replyId, authorId: String(r.author_id), hidden: r.hidden_at !== null, postId };
}

async function report(c: import('hono').Context<AppEnv>, replyId?: string) {
  const user = requireUser(c);
  const input = await body(c, ReportSchema);
  const { access } = await accessForPost(c.env, c.req.param('id') ?? '', user);
  const entity = await entityFor(c.env, access, c.req.param('id') ?? '', replyId);
  if (entity.authorId === user.id) throw new HttpError(409, 'own_content', 'You cannot report your own post or reply');
  await enforceDailyCap(c.env, 'content_reports', user.id, FORUM_LIMITS.reportsPerDay);
  // One report per person per item; reporting again is a no-op.
  await c.env.DB.prepare(
    `INSERT OR IGNORE INTO content_reports (id, entity_type, entity_id, chapter_id, reporter_id, reason, note)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(newId('rp'), entity.type, entity.id, access.chapter.id, user.id, input.reason, input.note)
    .run();
  return c.json({ post: await detailOr404(c.env, access, entity.postId) });
}

async function moderate(c: import('hono').Context<AppEnv>, replyId?: string) {
  const user = requireUser(c);
  const { action } = await body(c, ModerateSchema);
  const { access } = await accessForPost(c.env, c.req.param('id') ?? '', user);
  if (!access.canModerate) throw new HttpError(403, 'forbidden', 'Only chapter leads and facilitators moderate the forum');
  const entity = await entityFor(c.env, access, c.req.param('id') ?? '', replyId);
  const table = entity.type === 'post' ? 'posts' : 'post_replies';
  const resolve = (resolution: 'actioned' | 'dismissed') =>
    c.env.DB.prepare(
      `UPDATE content_reports SET resolution = ?, resolved_by = ?, resolved_at = datetime('now')
        WHERE entity_type = ? AND entity_id = ? AND resolution IS NULL`,
    ).bind(resolution, user.id, entity.type, entity.id);
  // Visible reply_count follows hiding and restoring a reply.
  const recount = (delta: 1 | -1) =>
    c.env.DB.prepare('UPDATE posts SET reply_count = MAX(reply_count + ?, 0) WHERE id = ?').bind(delta, entity.postId);

  const steps: Record<ModerationAction, () => D1PreparedStatement[]> = {
    hide: () =>
      entity.hidden
        ? [resolve('actioned')]
        : [
            c.env.DB.prepare(`UPDATE ${table} SET hidden_at = datetime('now'), hidden_by = ? WHERE id = ?`).bind(user.id, entity.id),
            resolve('actioned'),
            ...(entity.type === 'reply' ? [recount(-1)] : []),
          ],
    restore: () =>
      entity.hidden
        ? [
            c.env.DB.prepare(`UPDATE ${table} SET hidden_at = NULL, hidden_by = NULL WHERE id = ?`).bind(entity.id),
            ...(entity.type === 'reply' ? [recount(1)] : []),
          ]
        : [],
    dismiss: () => [resolve('dismissed')],
  };
  const batch = steps[action]();
  if (batch.length) await c.env.DB.batch(batch);
  return c.json({ post: await detailOr404(c.env, access, entity.postId) });
}

posts.post('/:id/report', (c) => report(c));
posts.post('/:id/moderate', (c) => moderate(c));
posts.post('/:id/replies/:replyId/report', (c) => report(c, c.req.param('replyId')));
posts.post('/:id/replies/:replyId/moderate', (c) => moderate(c, c.req.param('replyId')));
