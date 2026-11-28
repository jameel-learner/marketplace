/**
 * Job-search playbook routes and loader (CH12, ADR-027), registered on the chapters app:
 * GET /api/chapters/:slug/playbook (anyone who can see the chapter) and PUT (lead, co-lead, facilitator).
 *
 * @feature CH12
 */
import type { Hono } from 'hono';
import { DEFAULT_PLAYBOOK, PlaybookSchema, type ChapterPlaybook, type PlaybookStep } from '@bridge/shared';
import type { AppEnv, Env, SessionUser } from '../../env';
import { HttpError, body, newId, requireUser } from '../../lib/http';
import { SERVICE_SELECT, json, mapService } from '../../lib/repo';
import { chapterRow, isChapterAdmin, memberRole } from './repo';

type Row = Record<string, unknown>;

/** The chapter's steps, or the default playbook when its team has not written one. */
export async function playbookSteps(env: Env, chapterId: string): Promise<{ steps: PlaybookStep[]; isDefault: boolean; updatedAt: string | null; updatedBy: string | null }> {
  const r = await env.DB.prepare(
    `SELECT p.steps, p.updated_at, u.name AS updated_by FROM chapter_playbooks p JOIN users u ON u.id = p.updated_by WHERE p.chapter_id = ?`,
  )
    .bind(chapterId)
    .first<Row>();
  const steps = r ? json<PlaybookStep[]>(r.steps, []) : [];
  if (!r || steps.length === 0) return { steps: [...DEFAULT_PLAYBOOK], isDefault: true, updatedAt: null, updatedBy: null };
  return { steps, isDefault: false, updatedAt: String(r.updated_at), updatedBy: r.updated_by ? String(r.updated_by) : null };
}

async function readable(env: Env, slug: string): Promise<Row> {
  const row = await chapterRow(env, slug);
  if (!row || !['active', 'paused', 'archived'].includes(String(row.status))) throw new HttpError(404, 'not_found', 'Chapter not found');
  return row;
}

async function canEdit(env: Env, row: Row, user: SessionUser | null): Promise<boolean> {
  if (!user) return false;
  if (isChapterAdmin(user, (row.industry_id as string | null) ?? null)) return true;
  const role = await memberRole(env, String(row.id), user.id);
  return role === 'lead' || role === 'co_lead';
}

async function playbookOf(env: Env, row: Row, user: SessionUser | null): Promise<ChapterPlaybook> {
  const p = await playbookSteps(env, String(row.id));
  const ids = [...new Set(p.steps.map((s) => s.serviceId).filter((v): v is string => !!v))];
  const services = ids.length
    ? await env.DB.prepare(`${SERVICE_SELECT} WHERE s.id IN (SELECT value FROM json_each(?)) AND s.status = 'published'`).bind(JSON.stringify(ids)).all<Row>()
    : { results: [] as Row[] };
  const byId = new Map(services.results.map((s) => [String(s.id), mapService(s)]));
  return {
    chapter: { slug: String(row.slug), name: String(row.name) },
    steps: p.steps.map((s) => ({ ...s, service: s.serviceId ? (byId.get(s.serviceId) ?? null) : null })),
    isDefault: p.isDefault,
    canEdit: await canEdit(env, row, user),
    updatedAt: p.updatedAt,
    updatedBy: p.updatedBy,
  };
}

export function registerPlaybook(app: Hono<AppEnv>) {
  app.get('/:slug/playbook', async (c) => {
    const row = await readable(c.env, c.req.param('slug'));
    return c.json({ playbook: await playbookOf(c.env, row, c.get('user')) });
  });

  /** Replaces the whole list; an empty list returns the chapter to the default playbook. */
  app.put('/:slug/playbook', async (c) => {
    const user = requireUser(c);
    const { steps } = await body(c, PlaybookSchema);
    const row = await readable(c.env, c.req.param('slug'));
    if (!(await canEdit(c.env, row, user))) throw new HttpError(403, 'forbidden', 'Only the chapter lead, co-leads and facilitators edit the playbook');
    const chapterId = String(row.id);
    if (steps.length === 0) {
      await c.env.DB.prepare('DELETE FROM chapter_playbooks WHERE chapter_id = ?').bind(chapterId).run();
      return c.json({ playbook: await playbookOf(c.env, row, user) });
    }
    const serviceIds = [...new Set(steps.map((s) => s.serviceId).filter((v): v is string => !!v))];
    if (serviceIds.length) {
      const found = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM services WHERE status = 'published' AND id IN (SELECT value FROM json_each(?))")
        .bind(JSON.stringify(serviceIds))
        .first<{ n: number }>();
      if ((found?.n ?? 0) !== serviceIds.length) throw new HttpError(422, 'invalid', 'serviceId: choose published services');
    }
    // Keep ids the client sent back (so help-request links survive); new or duplicate ids get a fresh one.
    const seen = new Set<string>();
    const saved: PlaybookStep[] = steps.map((s) => {
      const id = s.id && /^[a-z0-9-]{1,40}$/.test(s.id) && !seen.has(s.id) ? s.id : newId('ps');
      seen.add(id);
      return { id, title: s.title, body: s.body, serviceId: s.serviceId };
    });
    await c.env.DB.prepare(
      `INSERT INTO chapter_playbooks (chapter_id, steps, updated_by) VALUES (?, ?, ?)
       ON CONFLICT(chapter_id) DO UPDATE SET steps = excluded.steps, updated_by = excluded.updated_by, updated_at = datetime('now')`,
    )
      .bind(chapterId, JSON.stringify(saved), user.id)
      .run();
    return c.json({ playbook: await playbookOf(c.env, row, user) });
  });
}
