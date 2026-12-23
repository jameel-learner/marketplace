/**
 * Chapters module: D1 queries and row -> DTO mapping. Routes stay thin; SQL lives here.
 * Privacy rules (ADR-020) are applied here, so every route returns the same shapes.
 *
 * @feature CH1 CH2 CH3 CH5 CH6 CH10 CH13
 */
import {
  CHAPTER_ROLES,
  type ChapterDetail,
  type ChapterPerson,
  type ChapterRole,
  type ChapterSummary,
  type Principles,
} from '@bridge/shared';
import type { Env, SessionUser } from '../../env';
import { HttpError, hasRole } from '../../lib/http';
import { SERVICE_SELECT, mapService } from '../../lib/repo';
import { notSample } from '../../lib/samples';
import { forumCounts } from './forum-repo';

type Row = Record<string, unknown>;

/** Hard caps keep every list inside the free-tier row budget. */
export const MAX_CHAPTERS = 200;
const MAX_MEMBERS = 500;
const MAX_SERVICES = 50;

const str = (v: unknown) => (v === null || v === undefined ? null : String(v));
const asRole = (v: unknown): ChapterRole | null =>
  (CHAPTER_ROLES as readonly string[]).includes(String(v)) ? (v as ChapterRole) : null;

// ── Principles (CH5) ────────────────────────────────────────────────────────

export async function currentPrinciples(env: Env, userId: string | null): Promise<Principles> {
  const p = await env.DB.prepare('SELECT version, title, body, published_at FROM principles ORDER BY version DESC LIMIT 1').first<Row>();
  if (!p) throw new HttpError(503, 'not_configured', 'No principles have been published yet');
  const accepted = userId
    ? await env.DB.prepare('SELECT MAX(version) AS v FROM principle_acceptances WHERE user_id = ?').bind(userId).first<{ v: number | null }>()
    : null;
  return {
    version: Number(p.version),
    title: String(p.title),
    body: String(p.body),
    publishedAt: String(p.published_at),
    acceptedVersion: accepted?.v ?? null,
  };
}

/**
 * Members must have accepted the current principles. If they have not, the request must
 * carry `acceptVersion` equal to the current version, which records the acceptance.
 */
export async function ensurePrinciplesAccepted(env: Env, userId: string, acceptVersion?: number): Promise<void> {
  const p = await currentPrinciples(env, userId);
  if (p.acceptedVersion === p.version) return;
  if (acceptVersion !== p.version) {
    throw new HttpError(409, 'principles_required', `Please read and accept the chapter principles (version ${p.version}) first`);
  }
  await env.DB.prepare('INSERT OR IGNORE INTO principle_acceptances (user_id, version) VALUES (?, ?)').bind(userId, p.version).run();
}

// ── Membership ──────────────────────────────────────────────────────────────

export async function memberRole(env: Env, chapterId: string, userId: string | null | undefined): Promise<ChapterRole | null> {
  if (!userId) return null;
  const r = await env.DB.prepare("SELECT role FROM chapter_members WHERE chapter_id = ? AND user_id = ? AND status = 'active'")
    .bind(chapterId, userId)
    .first<{ role: string }>();
  return r ? asRole(r.role) : null;
}

/** Facilitators of the chapter's industry; cross-industry chapters need an all-industry grant. */
export function isChapterAdmin(user: SessionUser | null, industryId: string | null): boolean {
  return hasRole(user, 'admin', industryId ?? '*');
}

/** Adds or reactivates a membership. An existing role is kept; a new member starts as `member`. */
export function joinStatement(env: Env, chapterId: string, userId: string, role: ChapterRole = 'member') {
  return env.DB.prepare(
    `INSERT INTO chapter_members (chapter_id, user_id, role) VALUES (?, ?, ?)
     ON CONFLICT(chapter_id, user_id) DO UPDATE SET status = 'active',
       role = CASE WHEN excluded.role = 'lead' THEN 'lead' ELSE chapter_members.role END`,
  ).bind(chapterId, userId, role);
}

// ── Forum suspensions (CH13, ADR-026) ───────────────────────────────────────

export interface ActiveSuspension {
  id: string;
  reason: string;
  endsAt: string | null;
  allChapters: boolean;
}

/** The member's active suspension covering this chapter (its own, or one for all chapters), if any. */
export async function activeSuspension(env: Env, userId: string | null | undefined, chapterId: string): Promise<ActiveSuspension | null> {
  if (!userId) return null;
  const r = await env.DB.prepare(
    `SELECT id, reason, ends_at, chapter_id FROM chapter_suspensions
      WHERE user_id = ? AND (chapter_id = ? OR chapter_id IS NULL)
        AND lifted_at IS NULL AND (ends_at IS NULL OR ends_at > datetime('now'))
      ORDER BY ends_at IS NULL DESC, ends_at DESC LIMIT 1`,
  )
    .bind(userId, chapterId)
    .first<{ id: string; reason: string; ends_at: string | null; chapter_id: string | null }>();
  return r ? { id: r.id, reason: r.reason, endsAt: r.ends_at, allChapters: r.chapter_id === null } : null;
}

// ── Reading chapters ────────────────────────────────────────────────────────

const CHAPTER_SELECT = `
  SELECT c.*,
    (SELECT COUNT(*) FROM chapter_members m WHERE m.chapter_id = c.id AND m.status = 'active') AS member_count,
    (SELECT m.role FROM chapter_members m WHERE m.chapter_id = c.id AND m.user_id = ?1 AND m.status = 'active') AS my_role
  FROM chapters c`;

async function peopleOf(env: Env, chapterIds: string[], roles: readonly ChapterRole[]): Promise<Map<string, ChapterPerson[]>> {
  const out = new Map<string, ChapterPerson[]>();
  if (chapterIds.length === 0) return out;
  const { results } = await env.DB.prepare(
    `SELECT m.chapter_id, m.user_id, m.role, m.focus, u.name
       FROM chapter_members m JOIN users u ON u.id = m.user_id
      WHERE m.status = 'active'
        AND m.chapter_id IN (SELECT value FROM json_each(?1))
        AND m.role IN (SELECT value FROM json_each(?2))
      ORDER BY CASE m.role WHEN 'lead' THEN 0 WHEN 'co_lead' THEN 1 WHEN 'panel' THEN 2 ELSE 3 END, u.name
      LIMIT ${MAX_MEMBERS}`,
  )
    .bind(JSON.stringify(chapterIds), JSON.stringify(roles))
    .all<Row>();
  for (const r of results) {
    const list = out.get(String(r.chapter_id)) ?? [];
    list.push({ userId: String(r.user_id), name: str(r.name) ?? 'Bridge member', role: asRole(r.role) ?? 'member', focus: str(r.focus) });
    out.set(String(r.chapter_id), list);
  }
  return out;
}

function mapSummary(r: Row, leads: ChapterPerson[]): ChapterSummary {
  return {
    id: String(r.id),
    slug: String(r.slug),
    name: String(r.name),
    description: String(r.description),
    industryId: str(r.industry_id),
    parentId: str(r.parent_id),
    status: String(r.status),
    memberCount: Number(r.member_count ?? 0),
    leads,
    myRole: asRole(r.my_role),
  };
}

/** Chapters matching `where` (bound from ?2 on; ?1 is the caller's id), with leads and my role. */
export async function listChapters(env: Env, userId: string | null, where: string, args: unknown[] = []): Promise<ChapterSummary[]> {
  const { results } = await env.DB.prepare(`${CHAPTER_SELECT} WHERE (${where}) AND ${notSample(env, 'c.proposed_by')} ORDER BY c.name LIMIT ${MAX_CHAPTERS}`)
    .bind(userId ?? '', ...args)
    .all<Row>();
  const leads = await peopleOf(env, results.map((r) => String(r.id)), ['lead', 'co_lead']);
  return results.map((r) => mapSummary(r, leads.get(String(r.id)) ?? []));
}

export async function chapterRow(env: Env, slugOrId: string): Promise<Row | null> {
  return env.DB.prepare(`SELECT * FROM chapters c WHERE (c.slug = ?1 OR c.id = ?1) AND ${notSample(env, 'c.proposed_by')}`).bind(slugOrId).first<Row>();
}

/**
 * Full chapter page. Returns null when the caller may not see it: chapters that are not
 * active are visible only to their proposer, their members and facilitators.
 */
export async function getChapterDetail(env: Env, slugOrId: string, user: SessionUser | null): Promise<ChapterDetail | null> {
  const row = await env.DB.prepare(`${CHAPTER_SELECT} WHERE (c.slug = ?2 OR c.id = ?2) AND ${notSample(env, 'c.proposed_by')}`).bind(user?.id ?? '', slugOrId).first<Row>();
  if (!row) return null;
  const id = String(row.id);
  const industryId = str(row.industry_id);
  const myRole = asRole(row.my_role);
  const canReview = isChapterAdmin(user, industryId);
  const isAuthor = !!user && row.proposed_by === user.id;
  if (row.status !== 'active' && !canReview && !isAuthor && !myRole) return null;

  const canManage = canReview || myRole === 'lead' || myRole === 'co_lead';
  const canReadForum = !!myRole || canReview;
  const [people, parent, children, domains, services, proposer, forum, suspension] = await Promise.all([
    peopleOf(env, [id], canManage ? CHAPTER_ROLES : ['lead', 'co_lead', 'panel']),
    row.parent_id ? env.DB.prepare('SELECT slug, name FROM chapters WHERE id = ?').bind(row.parent_id).first<Row>() : null,
    listChapters(env, user?.id ?? null, "c.parent_id = ?2 AND c.status = 'active'", [id]),
    env.DB.prepare('SELECT domain_id FROM chapter_domains WHERE chapter_id = ?').bind(id).all<{ domain_id: string }>(),
    env.DB.prepare(
      `${SERVICE_SELECT} JOIN chapter_services cs ON cs.service_id = s.id
        WHERE cs.chapter_id = ? AND s.status = 'published' AND ${notSample(env, 's.created_by')} ORDER BY s.published_at DESC LIMIT ${MAX_SERVICES}`,
    )
      .bind(id)
      .all<Row>(),
    row.proposed_by ? env.DB.prepare('SELECT name FROM users WHERE id = ?').bind(row.proposed_by).first<{ name: string | null }>() : null,
    forumCounts(env, id, canManage),
    activeSuspension(env, user?.id, id),
  ]);
  const everyone = people.get(id) ?? [];
  const team = everyone.filter((p) => p.role !== 'member');
  const contactPublic = Number(row.contact_public ?? 0) === 1;
  const hasContact = !!(row.contact_email || row.contact_whatsapp);
  const mayContact = !!myRole || canReview || contactPublic;

  return {
    ...mapSummary(row, team.filter((p) => p.role === 'lead' || p.role === 'co_lead')),
    parent: parent ? { slug: String(parent.slug), name: String(parent.name) } : null,
    children,
    contact: hasContact && mayContact ? { email: str(row.contact_email), whatsapp: str(row.contact_whatsapp) } : null,
    contactPublic,
    domainIds: domains.results.map((d) => d.domain_id),
    services: services.results.map(mapService),
    team,
    members: canManage ? everyone : null,
    canManage,
    canReview,
    isProposer: isAuthor,
    forum: {
      ...forum,
      canRead: canReadForum,
      canPost: canReadForum && row.status === 'active' && !suspension,
      canModerate: canManage,
      canSuspend: canReview,
      mySuspension: suspension ? { reason: suspension.reason, endsAt: suspension.endsAt, allChapters: suspension.allChapters } : null,
      isTeam: canReview || myRole === 'lead' || myRole === 'co_lead' || myRole === 'panel',
    },
    proposal:
      canReview || isAuthor
        ? { by: proposer?.name ?? 'Bridge member', note: str(row.proposal_note), createdAt: String(row.created_at) }
        : null,
  };
}
