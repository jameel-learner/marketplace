/**
 * Chapters module routes, mounted at /api/chapters and guarded by MODULES (ADR-017).
 * Lifecycle moves (approve, decline, withdraw, pause, archive) go through the generic
 * POST /api/flows/chapter/:id/transition endpoint (FL6), never through this file.
 *
 * The forum (CH6 CH7 CH9 CH13) adds /:slug/posts and /:slug/reports from ./forum.ts; the playbook (CH12)
 * adds /:slug/playbook from ./playbook.ts.
 *
 * The weekly lead digest (CH11) adds /digest from ./digest.ts.
 *
 * @feature CH1 CH2 CH3 CH4 CH5 CH10
 */
import { Hono } from 'hono';
import { z } from 'zod';
import {
  AutoJoinSchema,
  CHAPTER_FLOW,
  ChapterContactSchema,
  ChapterMemberUpdateSchema,
  ChapterProposalSchema,
  JoinChapterSchema,
  LEAD_ASSIGNABLE_ROLES,
  RESERVED_CHAPTER_SLUGS,
  ServiceChapterTagsSchema,
  chapterSlug,
  type ServiceChapters,
} from '@bridge/shared';
import type { AppEnv, Env, SessionUser } from '../../env';
import { HttpError, adminIndustries, body, hasRole, newId, requireUser } from '../../lib/http';
import { isServiceProvider } from '../../lib/repo';
import { notSample } from '../../lib/samples';
import { registerChapterForum } from './forum';
import { registerPlaybook } from './playbook';
import { registerDigest } from './digest';
import {
  chapterRow,
  currentPrinciples,
  ensurePrinciplesAccepted,
  getChapterDetail,
  isChapterAdmin,
  joinStatement,
  listChapters,
  memberRole,
} from './repo';

export const chapters = new Hono<AppEnv>();

/** Open proposals per person, so the review queue stays meaningful. */
const MAX_OPEN_PROPOSALS = 3;

// ── Directory (CH1) ─────────────────────────────────────────────────────────

chapters.get('/', async (c) => {
  const user = c.get('user');
  const industry = c.req.query('industry');
  const list = industry
    ? await listChapters(c.env, user?.id ?? null, "c.status = 'active' AND (c.industry_id = ?2 OR c.industry_id IS NULL)", [industry])
    : await listChapters(c.env, user?.id ?? null, "c.status = 'active'");
  return c.json({ chapters: list });
});

chapters.get('/mine', async (c) => {
  const user = requireUser(c);
  const list = await listChapters(
    c.env,
    user.id,
    "c.id IN (SELECT chapter_id FROM chapter_members WHERE user_id = ?1 AND status = 'active')",
  );
  return c.json({ chapters: list });
});

// ── Principles (CH5) ────────────────────────────────────────────────────────

chapters.get('/principles', async (c) => {
  return c.json({ principles: await currentPrinciples(c.env, c.get('user')?.id ?? null) });
});

chapters.post('/principles/accept', async (c) => {
  const user = requireUser(c);
  const { version } = await body(c, z.object({ version: z.number().int().min(1) }));
  await ensurePrinciplesAccepted(c.env, user.id, version);
  return c.json({ principles: await currentPrinciples(c.env, user.id) });
});

// ── Joining (CH2) ───────────────────────────────────────────────────────────

/**
 * After onboarding: join the active chapters mapped to the person's domain. With no domain
 * (or no mapped chapter) the industry's top-level chapter is joined instead.
 */
chapters.post('/auto-join', async (c) => {
  const user = requireUser(c);
  const input = await body(c, AutoJoinSchema);
  await ensurePrinciplesAccepted(c.env, user.id, input.acceptPrinciplesVersion);
  let ids: string[] = [];
  if (input.domainId) {
    const { results } = await c.env.DB.prepare(
      `SELECT c.id FROM chapters c JOIN chapter_domains d ON d.chapter_id = c.id
        WHERE d.domain_id = ? AND c.status = 'active' AND (c.industry_id = ? OR c.industry_id IS NULL) AND ${notSample(c.env, 'c.proposed_by')}`,
    )
      .bind(input.domainId, input.industryId)
      .all<{ id: string }>();
    ids = results.map((r) => r.id);
  }
  if (ids.length === 0) {
    const { results } = await c.env.DB.prepare(
      `SELECT id FROM chapters c WHERE industry_id = ? AND parent_id IS NULL AND status = 'active' AND ${notSample(c.env, 'c.proposed_by')}`,
    )
      .bind(input.industryId)
      .all<{ id: string }>();
    ids = results.map((r) => r.id);
  }
  if (ids.length) await c.env.DB.batch(ids.map((id) => joinStatement(c.env, id, user.id)));
  const joined = ids.length
    ? await listChapters(c.env, user.id, 'c.id IN (SELECT value FROM json_each(?2))', [JSON.stringify(ids)])
    : [];
  return c.json({ chapters: joined });
});

// ── Proposals (CH4, FL6) ────────────────────────────────────────────────────

chapters.post('/proposals', async (c) => {
  const user = requireUser(c);
  const input = await body(c, ChapterProposalSchema);
  await ensurePrinciplesAccepted(c.env, user.id, input.acceptPrinciplesVersion);

  const slug = chapterSlug(input.name);
  if (slug.length < 2 || (RESERVED_CHAPTER_SLUGS as readonly string[]).includes(slug)) {
    throw new HttpError(422, 'invalid', 'name: choose a different chapter name');
  }
  // Unfiltered on purpose: a hidden sample chapter still owns its slug (H7).
  if (await c.env.DB.prepare('SELECT 1 FROM chapters WHERE slug = ?1 OR id = ?1').bind(slug).first()) throw new HttpError(409, 'slug_taken', 'A chapter with this name already exists or is proposed');
  const open = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM chapters WHERE proposed_by = ? AND status = 'proposed'")
    .bind(user.id)
    .first<{ n: number }>();
  if ((open?.n ?? 0) >= MAX_OPEN_PROPOSALS) {
    throw new HttpError(409, 'limit', `You already have ${MAX_OPEN_PROPOSALS} proposals waiting for review`);
  }
  if (input.industryId) {
    const ok = await c.env.DB.prepare("SELECT 1 FROM industries WHERE id = ? AND status != 'draft'").bind(input.industryId).first();
    if (!ok) throw new HttpError(422, 'invalid', 'industryId: unknown industry');
  }
  if (input.parentId) {
    const parent = await chapterRow(c.env, input.parentId);
    if (!parent || parent.status !== 'active') throw new HttpError(422, 'invalid', 'parentId: unknown chapter');
  }
  if (input.domainIds.length) {
    const found = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM domains WHERE id IN (SELECT value FROM json_each(?))')
      .bind(JSON.stringify(input.domainIds))
      .first<{ n: number }>();
    if ((found?.n ?? 0) !== new Set(input.domainIds).size) throw new HttpError(422, 'invalid', 'domainIds: unknown domain');
  }

  const id = newId('ch');
  await c.env.DB.batch([
    // A new chapter starts in FL6's initial state; every later move goes through recordTransition.
    c.env.DB.prepare(
      `INSERT INTO chapters (id, slug, name, description, industry_id, parent_id, status, proposed_by, proposal_note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(id, slug, input.name, input.description, input.industryId, input.parentId, CHAPTER_FLOW.initial, user.id, input.reason),
    ...[...new Set(input.domainIds)].map((d) =>
      c.env.DB.prepare('INSERT INTO chapter_domains (chapter_id, domain_id) VALUES (?, ?)').bind(id, d),
    ),
  ]);
  return c.json({ chapter: await getChapterDetail(c.env, id, user) }, 201);
});

/** Facilitator queue: chapters in a given FL6 state, within the facilitator's industries. */
chapters.get('/review', async (c) => {
  const user = requireUser(c);
  const scope = adminIndustries(user);
  if (scope !== null && scope.length === 0) throw new HttpError(403, 'forbidden', 'This needs the admin role');
  const status = c.req.query('status') ?? 'proposed';
  if (!(CHAPTER_FLOW.states as readonly string[]).includes(status)) throw new HttpError(422, 'invalid', 'status: unknown state');
  const where = scope === null ? 'c.status = ?2' : 'c.status = ?2 AND c.industry_id IN (SELECT value FROM json_each(?3))';
  const rows = await listChapters(c.env, user.id, where, scope === null ? [status] : [status, JSON.stringify(scope)]);
  const details = await Promise.all(rows.slice(0, 50).map((r) => getChapterDetail(c.env, r.id, user)));
  return c.json({ chapters: details.filter((d) => d !== null) });
});

// ── Services in chapters (CH10) ─────────────────────────────────────────────

/** Tagged chapters of a service, plus the choices when the caller is a facilitator of its industry. */
async function serviceChapters(env: Env, serviceId: string, user: SessionUser | null): Promise<ServiceChapters> {
  const svc = await env.DB.prepare('SELECT id, industry_id, status FROM services WHERE id = ?')
    .bind(serviceId)
    .first<{ id: string; industry_id: string; status: string }>();
  if (!svc) throw new HttpError(404, 'not_found', 'Service not found');
  const canEdit = hasRole(user, 'admin', svc.industry_id);
  // Unpublished services stay private to their facilitators and donors, as on the service page.
  if (svc.status !== 'published' && !canEdit && !(user && (await isServiceProvider(env, svc.id, user.id)))) {
    throw new HttpError(404, 'not_found', 'Service not found');
  }
  const [tagged, options] = await Promise.all([
    env.DB.prepare(
      `SELECT c.id, c.slug, c.name FROM chapter_services cs JOIN chapters c ON c.id = cs.chapter_id
        WHERE cs.service_id = ? AND c.status IN ('active', 'paused') AND ${notSample(env, 'c.proposed_by')} ORDER BY c.name LIMIT 50`,
    )
      .bind(svc.id)
      .all<{ id: string; slug: string; name: string }>(),
    canEdit
      ? env.DB.prepare(
          `SELECT id, slug, name, industry_id FROM chapters c
            WHERE status = 'active' AND (industry_id = ? OR industry_id IS NULL) AND ${notSample(env, 'c.proposed_by')} ORDER BY name LIMIT 200`,
        )
          .bind(svc.industry_id)
          .all<{ id: string; slug: string; name: string; industry_id: string | null }>()
      : null,
  ]);
  return {
    serviceId: svc.id,
    chapters: tagged.results,
    options: options ? options.results.map((o) => ({ id: o.id, slug: o.slug, name: o.name, industryId: o.industry_id })) : null,
    canEdit,
  };
}

chapters.get('/service-tags/:serviceId', async (c) => {
  return c.json({ tags: await serviceChapters(c.env, c.req.param('serviceId'), c.get('user')) });
});

/** A facilitator of the service's industry lists it in chapters of that industry or cross-industry ones. */
chapters.put('/service-tags/:serviceId', async (c) => {
  const user = requireUser(c);
  const { chapterIds } = await body(c, ServiceChapterTagsSchema);
  const current = await serviceChapters(c.env, c.req.param('serviceId'), user);
  if (!current.canEdit) throw new HttpError(403, 'forbidden', 'Only a facilitator of this service\'s industry can change its chapters');
  const allowed = new Set((current.options ?? []).map((o) => o.id));
  const wanted = [...new Set(chapterIds)];
  const bad = wanted.filter((id) => !allowed.has(id));
  if (bad.length) throw new HttpError(422, 'invalid', 'chapterIds: choose active chapters of this industry or cross-industry ones');
  const db = c.env.DB;
  // Paused chapters keep their tags: only active ones are offered, so only those are replaced.
  await db.batch([
    db.prepare(
      "DELETE FROM chapter_services WHERE service_id = ? AND chapter_id IN (SELECT id FROM chapters WHERE status = 'active')",
    ).bind(current.serviceId),
    ...wanted.map((id) => db.prepare('INSERT OR IGNORE INTO chapter_services (chapter_id, service_id) VALUES (?, ?)').bind(id, current.serviceId)),
  ]);
  return c.json({ tags: await serviceChapters(c.env, current.serviceId, user) });
});

// ── Forum (CH6, CH13): registered before /:slug so the paths stay explicit ─

registerDigest(chapters);
registerChapterForum(chapters);
registerPlaybook(chapters);

// ── One chapter (CH1, CH3) ──────────────────────────────────────────────────

chapters.get('/:slug', async (c) => {
  const chapter = await getChapterDetail(c.env, c.req.param('slug'), c.get('user'));
  if (!chapter) throw new HttpError(404, 'not_found', 'Chapter not found');
  return c.json({ chapter });
});

chapters.post('/:slug/join', async (c) => {
  const user = requireUser(c);
  const input = await body(c, JoinChapterSchema);
  const row = await chapterRow(c.env, c.req.param('slug'));
  if (!row || row.status !== 'active') throw new HttpError(404, 'not_found', 'Chapter not found');
  await ensurePrinciplesAccepted(c.env, user.id, input.acceptPrinciplesVersion);
  await joinStatement(c.env, String(row.id), user.id).run();
  return c.json({ chapter: await getChapterDetail(c.env, String(row.id), user) });
});

chapters.post('/:slug/leave', async (c) => {
  const user = requireUser(c);
  const row = await chapterRow(c.env, c.req.param('slug'));
  if (!row) throw new HttpError(404, 'not_found', 'Chapter not found');
  const role = await memberRole(c.env, String(row.id), user.id);
  if (!role) throw new HttpError(409, 'not_member', 'You are not a member of this chapter');
  if (role === 'lead') throw new HttpError(409, 'lead_cannot_leave', 'Hand the chapter to another lead first (ask a facilitator)');
  await c.env.DB.prepare(
    "UPDATE chapter_members SET status = 'left', role = 'member', focus = NULL WHERE chapter_id = ? AND user_id = ?",
  )
    .bind(row.id, user.id)
    .run();
  const chapter = await getChapterDetail(c.env, String(row.id), user);
  return c.json({ chapter });
});

/** CH3: leads and co-leads assign co-leads, panel and members; only facilitators appoint leads. */
chapters.put('/:slug/members/:userId', async (c) => {
  const user = requireUser(c);
  const input = await body(c, ChapterMemberUpdateSchema);
  const row = await chapterRow(c.env, c.req.param('slug'));
  if (!row) throw new HttpError(404, 'not_found', 'Chapter not found');
  const chapterId = String(row.id);
  const targetId = c.req.param('userId');
  const isAdmin = isChapterAdmin(user, (row.industry_id as string | null) ?? null);
  const myRole = await memberRole(c.env, chapterId, user.id);
  if (!isAdmin && myRole !== 'lead' && myRole !== 'co_lead') {
    throw new HttpError(403, 'forbidden', 'Only chapter leads and facilitators manage roles');
  }
  const targetRole = await memberRole(c.env, chapterId, targetId);
  if (!targetRole) throw new HttpError(404, 'not_found', 'That person is not an active member');
  if (!isAdmin) {
    if (!(LEAD_ASSIGNABLE_ROLES as readonly string[]).includes(input.role)) {
      throw new HttpError(403, 'forbidden', 'Only a facilitator can appoint a chapter lead');
    }
    if (targetRole === 'lead') throw new HttpError(403, 'forbidden', "Only a facilitator can change a lead's role");
  }
  await c.env.DB.prepare('UPDATE chapter_members SET role = ?, focus = ? WHERE chapter_id = ? AND user_id = ?')
    .bind(input.role, input.focus, chapterId, targetId)
    .run();
  return c.json({ chapter: await getChapterDetail(c.env, chapterId, user) });
});

/** CH3: the lead's contact, shown to members, and to everyone only if `isPublic` (ADR-020). */
chapters.put('/:slug/contact', async (c) => {
  const user = requireUser(c);
  const input = await body(c, ChapterContactSchema);
  const row = await chapterRow(c.env, c.req.param('slug'));
  if (!row) throw new HttpError(404, 'not_found', 'Chapter not found');
  const chapterId = String(row.id);
  const isAdmin = isChapterAdmin(user, (row.industry_id as string | null) ?? null);
  if (!isAdmin && (await memberRole(c.env, chapterId, user.id)) !== 'lead') {
    throw new HttpError(403, 'forbidden', 'Only the chapter lead or a facilitator can change the contact');
  }
  await c.env.DB.prepare(
    "UPDATE chapters SET contact_email = ?, contact_whatsapp = ?, contact_public = ?, updated_at = datetime('now') WHERE id = ?",
  )
    .bind(input.email, input.whatsapp, input.isPublic ? 1 : 0, chapterId)
    .run();
  return c.json({ chapter: await getChapterDetail(c.env, chapterId, user) });
});
