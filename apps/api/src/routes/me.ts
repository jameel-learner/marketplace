/** @feature P2 P5 P8 S2 S6 S8 S13 S16 S17 */
import { Hono } from 'hono';
import { OnboardingSchema, OutcomeSchema, PortfolioItemSchema, ProfileSchema, SeekerNeedSchema } from '@bridge/shared';
import type { AppEnv } from '../env';
import { HttpError, body, hasRole, newId, requireRole, requireUser } from '../lib/http';
import {
  ENROLLMENT_SELECT,
  SERVICE_SELECT,
  getActiveNeeds,
  getMe,
  mapEnrollment,
  mapNeed,
  mapOutcome,
  mapService,
  matchesForNeeds,
} from '../lib/repo';

export const me = new Hono<AppEnv>();

me.get('/', async (c) => {
  const user = c.get('user');
  return c.json({ me: user ? await getMe(c.env, user.id) : null });
});

/** First-run: name, industry, self-serve roles (seeker and/or provider). */
me.put('/onboarding', async (c) => {
  const user = requireUser(c);
  const input = await body(c, OnboardingSchema);
  const industry = await c.env.DB.prepare("SELECT id FROM industries WHERE id = ? AND status != 'draft'")
    .bind(input.industryId)
    .first();
  if (!industry) throw new HttpError(422, 'invalid', 'Unknown industry');
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE users SET name = ? WHERE id = ?').bind(input.name, user.id),
    c.env.DB.prepare(
      `INSERT INTO profiles (user_id, industry_id) VALUES (?, ?)
       ON CONFLICT(user_id) DO UPDATE SET industry_id = excluded.industry_id, updated_at = datetime('now')`,
    ).bind(user.id, input.industryId),
    c.env.DB.prepare("DELETE FROM user_roles WHERE user_id = ? AND role IN ('seeker','provider')").bind(user.id),
    ...input.roles.map((role) =>
      c.env.DB.prepare("INSERT INTO user_roles (user_id, role, industry_id) VALUES (?, ?, '*')").bind(user.id, role),
    ),
  ]);
  return c.json({ me: await getMe(c.env, user.id) });
});

me.put('/profile', async (c) => {
  const user = requireUser(c);
  const p = await body(c, ProfileSchema);
  if (p.name) await c.env.DB.prepare('UPDATE users SET name = ? WHERE id = ?').bind(p.name, user.id).run();
  await c.env.DB.prepare(
    `INSERT INTO profiles (user_id, headline, location, years_experience, current_status, provider_type, survival_story, weekly_hours, organisation)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
     ON CONFLICT(user_id) DO UPDATE SET headline = ?2, location = ?3, years_experience = ?4, current_status = ?5,
       provider_type = ?6, survival_story = ?7, weekly_hours = ?8, organisation = ?9, updated_at = datetime('now')`,
  )
    .bind(
      user.id,
      p.headline ?? null,
      p.location ?? null,
      p.yearsExperience ?? null,
      p.currentStatus ?? null,
      p.providerType ?? null,
      p.survivalStory ?? null,
      p.weeklyHours ?? null,
      p.organisation ?? null,
    )
    .run();
  return c.json({ me: await getMe(c.env, user.id) });
});

/** S2/S17 situation intake. A new need replaces the active need of the same horizon. */
me.post('/needs', async (c) => {
  const user = requireRole(c, 'seeker');
  const input = await body(c, SeekerNeedSchema);
  const profile = await c.env.DB.prepare('SELECT industry_id FROM profiles WHERE user_id = ?')
    .bind(user.id)
    .first<{ industry_id: string | null }>();
  if (!profile?.industry_id) throw new HttpError(409, 'onboarding_required', 'Finish onboarding first');
  const id = newId('nd');
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE seeker_needs SET active = 0 WHERE user_id = ? AND horizon = ?').bind(user.id, input.horizon),
    c.env.DB.prepare(
      `INSERT INTO seeker_needs (id, user_id, industry_id, horizon, goal_type, target_role_id, target_skills, urgency, preferred_mode, availability, level, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      id,
      user.id,
      profile.industry_id,
      input.horizon,
      input.goalType,
      input.targetRoleId ?? null,
      JSON.stringify(input.targetSkillIds),
      input.urgency,
      input.preferredMode,
      JSON.stringify(input.availability),
      input.level,
      input.notes ?? null,
    ),
  ]);
  const row = await c.env.DB.prepare('SELECT * FROM seeker_needs WHERE id = ?').bind(id).first();
  return c.json({ need: mapNeed(row!) }, 201);
});

/** S8 recipient page data: needs (S17), enrollments, outcomes. */
me.get('/journey', async (c) => {
  const user = requireUser(c);
  const [needs, enrollments, outcomes] = await Promise.all([
    getActiveNeeds(c.env, user.id),
    c.env.DB.prepare(`${ENROLLMENT_SELECT} WHERE e.seeker_id = ? ORDER BY e.updated_at DESC`).bind(user.id).all(),
    c.env.DB.prepare('SELECT * FROM outcomes WHERE seeker_id = ? ORDER BY created_at DESC').bind(user.id).all(),
  ]);
  return c.json({
    need: needs.short ?? needs.long,
    needs,
    enrollments: enrollments.results.map(mapEnrollment),
    outcomes: outcomes.results.map(mapOutcome),
  });
});

/** S6 recommendations from the matcher (M1/M3). */
me.get('/recommendations', async (c) => {
  const user = requireUser(c);
  if (!hasRole(user, 'seeker')) return c.json({ matches: [] });
  return c.json({ matches: await matchesForNeeds(c.env, await getActiveNeeds(c.env, user.id), user.id) });
});

/** P5/P8: services I deliver, in any state (approval happens through FL2 transitions). */
me.get('/services', async (c) => {
  const user = requireRole(c, 'provider');
  const { results } = await c.env.DB.prepare(
    `${SERVICE_SELECT} WHERE s.id IN (SELECT service_id FROM service_providers WHERE user_id = ?) AND s.status != 'archived'
      ORDER BY s.status = 'pending_approval' DESC, s.updated_at DESC`,
  )
    .bind(user.id)
    .all();
  return c.json({ services: results.map(mapService) });
});

/** S16 portfolio: projects, certificates, work samples and links. */
const PORTFOLIO_LIMIT = 30;
const mapPortfolio = (r: Record<string, unknown>) => ({
  id: String(r.id),
  kind: r.kind,
  title: String(r.title),
  url: r.url === null || r.url === undefined ? null : String(r.url),
  description: r.description === null || r.description === undefined ? null : String(r.description),
  createdAt: String(r.created_at),
});

me.get('/portfolio', async (c) => {
  const user = requireUser(c);
  const { results } = await c.env.DB.prepare('SELECT * FROM portfolio_items WHERE user_id = ? ORDER BY created_at DESC LIMIT ?')
    .bind(user.id, PORTFOLIO_LIMIT)
    .all();
  return c.json({ items: results.map(mapPortfolio) });
});

me.post('/portfolio', async (c) => {
  const user = requireUser(c);
  const input = await body(c, PortfolioItemSchema);
  const count = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM portfolio_items WHERE user_id = ?').bind(user.id).first<{ n: number }>();
  if ((count?.n ?? 0) >= PORTFOLIO_LIMIT) throw new HttpError(409, 'limit', `A portfolio holds up to ${PORTFOLIO_LIMIT} items`);
  const id = newId('pf');
  await c.env.DB.prepare('INSERT INTO portfolio_items (id, user_id, kind, title, url, description) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(id, user.id, input.kind, input.title, input.url ?? null, input.description ?? null)
    .run();
  const row = await c.env.DB.prepare('SELECT * FROM portfolio_items WHERE id = ?').bind(id).first();
  return c.json({ item: mapPortfolio(row!) }, 201);
});

me.delete('/portfolio/:id', async (c) => {
  const user = requireUser(c);
  const res = await c.env.DB.prepare('DELETE FROM portfolio_items WHERE id = ? AND user_id = ?').bind(c.req.param('id'), user.id).run();
  if (res.meta.changes !== 1) throw new HttpError(404, 'not_found', 'Portfolio item not found');
  return c.json({ ok: true });
});

/** S13 outcome reporting; starts FL4 in 'reported'. */
me.post('/outcomes', async (c) => {
  const user = requireRole(c, 'seeker');
  const input = await body(c, OutcomeSchema);
  const id = newId('oc');
  await c.env.DB.prepare(
    'INSERT INTO outcomes (id, seeker_id, service_id, kind, detail, amount, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
  )
    .bind(id, user.id, input.serviceId ?? null, input.kind, input.detail ?? null, input.amount ?? null, 'reported')
    .run();
  const row = await c.env.DB.prepare('SELECT * FROM outcomes WHERE id = ?').bind(id).first();
  return c.json({ outcome: mapOutcome(row!) }, 201);
});
