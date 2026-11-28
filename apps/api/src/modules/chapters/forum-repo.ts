/**
 * Chapter forum: access rules, D1 queries and row -> DTO mapping (ADR-020, ADR-022).
 * Anonymity is applied in mapAuthor(), so every route returns the same shapes.
 *
 * @feature CH6 CH7 CH9 CH13
 */
import {
  ANONYMOUS_NAME,
  CHAPTER_ROLES,
  FORUM_LIMITS,
  POST_KINDS,
  REPORT_REASONS,
  encodeCursor,
  type ChapterRole,
  type ForumAuthor,
  type ForumReply,
  type PostDetail,
  type PostKind,
  type PostPage,
  type PostSummary,
  type ReportReason,
  type ReportedItem,
} from '@bridge/shared';
import type { Env, SessionUser } from '../../env';
import { HttpError } from '../../lib/http';
import { SERVICE_SELECT, json, mapService } from '../../lib/repo';
import { isChapterAdmin, memberRole } from './repo';

type Row = Record<string, unknown>;

const str = (v: unknown) => (v === null || v === undefined ? null : String(v));
const asRole = (v: unknown): ChapterRole | null =>
  (CHAPTER_ROLES as readonly string[]).includes(String(v)) ? (v as ChapterRole) : null;

// ── Access (ADR-022) ────────────────────────────────────────────────────────

export interface ForumAccess {
  chapter: { id: string; slug: string; name: string; status: string };
  userId: string | null;
  role: ChapterRole | null;
  isAdmin: boolean;
  canRead: boolean;
  canPost: boolean;
  canModerate: boolean;
  /** Sees who wrote anonymous items (ADR-020): lead, co-lead, panel, facilitator. */
  seesAnonymous: boolean;
}

export async function forumAccess(env: Env, chapter: Row, user: SessionUser | null): Promise<ForumAccess> {
  const id = String(chapter.id);
  const role = await memberRole(env, id, user?.id);
  const isAdmin = isChapterAdmin(user, str(chapter.industry_id));
  const canRead = !!role || isAdmin;
  return {
    chapter: { id, slug: String(chapter.slug), name: String(chapter.name), status: String(chapter.status) },
    userId: user?.id ?? null,
    role,
    isAdmin,
    canRead,
    canPost: canRead && chapter.status === 'active',
    canModerate: isAdmin || role === 'lead' || role === 'co_lead',
    seesAnonymous: isAdmin || role === 'lead' || role === 'co_lead' || role === 'panel',
  };
}

export function requireRead(access: ForumAccess): void {
  if (!access.userId) throw new HttpError(401, 'unauthenticated', 'Sign in to continue');
  if (!access.canRead) throw new HttpError(403, 'members_only', 'Join this chapter to read and write in its forum');
}

export function requirePost(access: ForumAccess): void {
  requireRead(access);
  if (!access.canPost) throw new HttpError(409, 'chapter_inactive', 'This chapter is paused or closed, so its forum is read-only');
}

/** Counts for the chapter page header (visible posts and the moderators' open reports). */
export async function forumCounts(env: Env, chapterId: string, moderator: boolean): Promise<{ postCount: number; openReports: number | null }> {
  const r = await env.DB.prepare(
    `SELECT (SELECT COUNT(*) FROM posts WHERE chapter_id = ?1 AND hidden_at IS NULL) AS posts,
            (SELECT COUNT(*) FROM content_reports WHERE chapter_id = ?1 AND resolution IS NULL) AS reports`,
  )
    .bind(chapterId)
    .first<{ posts: number; reports: number }>();
  return { postCount: r?.posts ?? 0, openReports: moderator ? (r?.reports ?? 0) : null };
}

// ── Mapping ─────────────────────────────────────────────────────────────────

function mapAuthor(r: Row, access: ForumAccess): ForumAuthor {
  const anonymous = Number(r.anonymous) === 1;
  const isMe = access.userId !== null && r.author_id === access.userId;
  if (anonymous && !isMe && !access.seesAnonymous) {
    return { userId: null, name: ANONYMOUS_NAME, chapterRole: null, isMe: false, revealed: false };
  }
  return {
    userId: String(r.author_id),
    name: str(r.author_name) ?? 'Bridge member',
    chapterRole: asRole(r.author_role),
    isMe,
    revealed: anonymous,
  };
}

function moderation(r: Row, access: ForumAccess) {
  return {
    hidden: r.hidden_at !== null && r.hidden_at !== undefined,
    openReports: access.canModerate ? Number(r.open_reports ?? 0) : null,
    reportedByMe: Number(r.reported_by_me ?? 0) === 1,
  };
}

function mapPost(r: Row, access: ForumAccess): PostSummary {
  return {
    id: String(r.id),
    chapter: { id: access.chapter.id, slug: access.chapter.slug, name: access.chapter.name },
    kind: ((POST_KINDS as readonly string[]).includes(String(r.kind)) ? r.kind : 'discussion') as PostKind,
    title: String(r.title),
    excerpt: String(r.excerpt ?? ''),
    anonymous: Number(r.anonymous) === 1,
    author: mapAuthor(r, access),
    replyCount: Number(r.reply_count ?? 0),
    lastActivityAt: String(r.last_activity_at),
    createdAt: String(r.created_at),
    ...moderation(r, access),
  };
}

/**
 * Shared column list for posts and replies. Binds: ?1 = caller id, ?2 = entity type
 * ('post' | 'reply'). `alias` is the table alias.
 */
function itemColumns(alias: string): string {
  return `${alias}.author_id, ${alias}.anonymous, ${alias}.hidden_at, ${alias}.created_at, u.name AS author_name,
    (SELECT m.role FROM chapter_members m WHERE m.chapter_id = ?3 AND m.user_id = ${alias}.author_id AND m.status = 'active') AS author_role,
    (SELECT COUNT(*) FROM content_reports r WHERE r.entity_type = ?2 AND r.entity_id = ${alias}.id AND r.resolution IS NULL) AS open_reports,
    EXISTS (SELECT 1 FROM content_reports r WHERE r.entity_type = ?2 AND r.entity_id = ${alias}.id AND r.reporter_id = ?1) AS reported_by_me`;
}

/** Hidden items are seen only by moderators and their author. Binds ?1 (caller) and ?4 (1 = moderator). */
const VISIBLE = (alias: string) => `(${alias}.hidden_at IS NULL OR ?4 = 1 OR ${alias}.author_id = ?1)`;

// ── Feed (CH6) ──────────────────────────────────────────────────────────────

export async function listPosts(
  env: Env,
  access: ForumAccess,
  opts: { kind?: PostKind; cursor: [string, string] | null; limit: number },
): Promise<PostPage> {
  const args: unknown[] = [access.userId ?? '', 'post', access.chapter.id, access.canModerate ? 1 : 0];
  let where = `p.chapter_id = ?3 AND ${VISIBLE('p')}`;
  if (opts.kind) {
    args.push(opts.kind);
    where += ` AND p.kind = ?${args.length}`;
  }
  if (opts.cursor) {
    args.push(opts.cursor[0], opts.cursor[1]);
    const t = args.length - 1;
    where += ` AND (p.last_activity_at < ?${t} OR (p.last_activity_at = ?${t} AND p.id < ?${t + 1}))`;
  }
  const { results } = await env.DB.prepare(
    `SELECT p.id, p.kind, p.title, substr(p.body, 1, 240) AS excerpt, p.reply_count, p.last_activity_at, ${itemColumns('p')}
       FROM posts p JOIN users u ON u.id = p.author_id
      WHERE ${where}
      ORDER BY p.last_activity_at DESC, p.id DESC
      LIMIT ${opts.limit + 1}`,
  )
    .bind(...args)
    .all<Row>();
  const page = results.slice(0, opts.limit);
  const last = page[page.length - 1];
  return {
    posts: page.map((r) => mapPost(r, access)),
    nextCursor: results.length > opts.limit && last ? encodeCursor(String(last.last_activity_at), String(last.id)) : null,
  };
}

// ── One post (CH6, CH7, CH9) ────────────────────────────────────────────────

export async function postRow(env: Env, id: string): Promise<Row | null> {
  return env.DB.prepare(
    `SELECT p.*, c.slug AS chapter_slug FROM posts p JOIN chapters c ON c.id = p.chapter_id WHERE p.id = ?`,
  )
    .bind(id)
    .first<Row>();
}

/** The post with its replies, or null when the caller may not see it (hidden and not theirs). */
export async function getPostDetail(env: Env, access: ForumAccess, postId: string): Promise<PostDetail | null> {
  const mod = access.canModerate ? 1 : 0;
  const base = [access.userId ?? '', 'post', access.chapter.id, mod];
  const post = await env.DB.prepare(
    `SELECT p.id, p.kind, p.title, p.body, substr(p.body, 1, 240) AS excerpt, p.reply_count, p.last_activity_at, ${itemColumns('p')}
       FROM posts p JOIN users u ON u.id = p.author_id
      WHERE p.chapter_id = ?3 AND ${VISIBLE('p')} AND p.id = ?5`,
  )
    .bind(...base, postId)
    .first<Row>();
  if (!post) return null;

  const { results: replyRows } = await env.DB.prepare(
    `SELECT x.id, x.body, x.service_id, ${itemColumns('x')}
       FROM post_replies x JOIN users u ON u.id = x.author_id
      WHERE x.post_id = ?5 AND ${VISIBLE('x')}
      ORDER BY x.created_at, x.id
      LIMIT ${FORUM_LIMITS.maxReplies}`,
  )
    .bind(access.userId ?? '', 'reply', access.chapter.id, mod, postId)
    .all<Row>();

  const serviceIds = [...new Set(replyRows.map((r) => str(r.service_id)).filter((v): v is string => !!v))];
  const [services, enrolments] = serviceIds.length
    ? await Promise.all([
        env.DB.prepare(`${SERVICE_SELECT} WHERE s.id IN (SELECT value FROM json_each(?)) AND s.status = 'published'`)
          .bind(JSON.stringify(serviceIds))
          .all<Row>(),
        access.userId
          ? env.DB.prepare('SELECT service_id, status FROM enrollments WHERE seeker_id = ? AND service_id IN (SELECT value FROM json_each(?))')
              .bind(access.userId, JSON.stringify(serviceIds))
              .all<{ service_id: string; status: string }>()
          : { results: [] as { service_id: string; status: string }[] },
      ])
    : [{ results: [] as Row[] }, { results: [] as { service_id: string; status: string }[] }];
  const serviceById = new Map(services.results.map((s) => [String(s.id), mapService(s)]));
  const enrolledBy = new Map(enrolments.results.map((e) => [e.service_id, e.status]));

  const replies: ForumReply[] = replyRows.map((r) => {
    const sid = str(r.service_id);
    return {
      id: String(r.id),
      body: String(r.body),
      anonymous: Number(r.anonymous) === 1,
      author: mapAuthor(r, access),
      createdAt: String(r.created_at),
      service: sid ? (serviceById.get(sid) ?? null) : null,
      myEnrollmentStatus: sid ? (enrolledBy.get(sid) ?? null) : null,
      ...moderation(r, access),
    };
  });

  return {
    ...mapPost(post, access),
    body: String(post.body),
    replies,
    canReply: access.canPost && post.hidden_at === null,
    canModerate: access.canModerate,
  };
}

// ── Limits ──────────────────────────────────────────────────────────────────

/** Throws 429 when the caller has reached a daily cap (ADR-022). */
export async function enforceDailyCap(env: Env, table: 'posts' | 'post_replies' | 'content_reports', userId: string, cap: number) {
  const column = table === 'content_reports' ? 'reporter_id' : 'author_id';
  const r = await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${column} = ? AND created_at > datetime('now', '-1 day')`)
    .bind(userId)
    .first<{ n: number }>();
  if ((r?.n ?? 0) >= cap) throw new HttpError(429, 'rate_limited', 'You have reached today’s limit. Please try again tomorrow.');
}

export async function enforcePromotionLimit(env: Env, chapterId: string, userId: string) {
  const r = await env.DB.prepare(
    `SELECT 1 FROM posts WHERE chapter_id = ? AND author_id = ? AND kind = 'promotion'
        AND created_at > datetime('now', ?)`,
  )
    .bind(chapterId, userId, `-${FORUM_LIMITS.promotionEveryDays} days`)
    .first();
  if (r) throw new HttpError(429, 'rate_limited', `One promotion per chapter every ${FORUM_LIMITS.promotionEveryDays} days`);
}

// ── Reports queue (CH13) ────────────────────────────────────────────────────

const asReason = (v: unknown): ReportReason => ((REPORT_REASONS as readonly string[]).includes(String(v)) ? (v as ReportReason) : 'other');

export async function listReports(env: Env, chapterId: string): Promise<ReportedItem[]> {
  const { results } = await env.DB.prepare(
    `SELECT r.entity_type, r.entity_id, COUNT(*) AS n, MIN(r.created_at) AS first_at,
            json_group_array(r.reason) AS reasons,
            json_group_array(r.note) AS notes,
            COALESCE(p.id, x.post_id) AS post_id,
            COALESCE(p.title, px.title) AS post_title,
            substr(COALESCE(p.body, x.body), 1, 240) AS excerpt,
            COALESCE(p.hidden_at, x.hidden_at) AS hidden_at
       FROM content_reports r
       LEFT JOIN posts p ON r.entity_type = 'post' AND p.id = r.entity_id
       LEFT JOIN post_replies x ON r.entity_type = 'reply' AND x.id = r.entity_id
       LEFT JOIN posts px ON px.id = x.post_id
      WHERE r.chapter_id = ? AND r.resolution IS NULL
      GROUP BY r.entity_type, r.entity_id
      ORDER BY first_at
      LIMIT 50`,
  )
    .bind(chapterId)
    .all<Row>();
  return results
    .filter((r) => r.post_id !== null)
    .map((r) => ({
      entityType: r.entity_type === 'reply' ? 'reply' : 'post',
      entityId: String(r.entity_id),
      postId: String(r.post_id),
      postTitle: String(r.post_title ?? ''),
      excerpt: String(r.excerpt ?? ''),
      hidden: r.hidden_at !== null,
      reasons: [...new Set(json<unknown[]>(r.reasons, []).map(asReason))],
      notes: json<(string | null)[]>(r.notes, []).filter((n): n is string => !!n),
      reportCount: Number(r.n),
      firstReportedAt: String(r.first_at),
    }));
}
