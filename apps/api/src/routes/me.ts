/** @feature P2 P5 P8 S2 S6 S8 S13 */
import { Hono } from 'hono';
import { OnboardingSchema, OutcomeSchema, ProfileSchema, SeekerNeedSchema } from '@bridge/shared';
import type { AppEnv } from '../env';
import { HttpError, body, hasRole, newId, requireRole, requireUser } from '../lib/http';
import {
  ENROLLMENT_SELECT,
  SERVICE_SELECT,
  getActiveNeed,
  getMe,
  mapEnrollment,
  mapNeed,
  mapOutcome,
  mapService,
  matchesFor,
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
  await c.env.DB.prepare(
    `INSERT INTO profiles (user_id, headline, location, years_experience, current_status, provider_type, survival_story, weekly_hours)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
     ON CONFLICT(user_id) DO UPDATE SET headline = ?2, location = ?3, years_experience = ?4, current_status = ?5,
       provider_type = ?6, survival_story = ?7, weekly_hours = ?8, updated_at = datetime('now')`,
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
    )
    .run();
  return c.json({ me: await getMe(c.env, user.id) });
});

/** S2 situation intake. A new need replaces the active one. */
me.post('/needs', async (c) => {
  const user = requireRole(c, 'seeker');
  const input = await body(c, SeekerNeedSchema);
  const profile = await c.env.DB.prepare('SELECT industry_id FROM profiles WHERE user_id = ?')
    .bind(user.id)
    .first<{ industry_id: string | null }>();
  if (!profile?.industry_id) throw new HttpError(409, 'onboarding_required', 'Finish onboarding first');
  const id = newId('nd');
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE seeker_needs SET active = 0 WHERE user_id = ?').bind(user.id),
    c.env.DB.prepare(
      `INSERT INTO seeker_needs (id, user_id, industry_id, goal_type, target_role_id, target_skills, urgency, preferred_mode, availability, level, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      id,
      user.id,
      profile.industry_id,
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

/** S8 My Journey. */
me.get('/journey', async (c) => {
  const user = requireUser(c);
  const [need, enrollments, outcomes] = await Promise.all([
    getActiveNeed(c.env, user.id),
    c.env.DB.prepare(`${ENROLLMENT_SELECT} WHERE e.seeker_id = ? ORDER BY e.updated_at DESC`).bind(user.id).all(),
    c.env.DB.prepare('SELECT * FROM outcomes WHERE seeker_id = ? ORDER BY created_at DESC').bind(user.id).all(),
  ]);
  return c.json({
    need,
    enrollments: enrollments.results.map(mapEnrollment),
    outcomes: outcomes.results.map(mapOutcome),
  });
});

/** S6 recommendations from the matcher (M1/M3). */
me.get('/recommendations', async (c) => {
  const user = requireUser(c);
  if (!hasRole(user, 'seeker')) return c.json({ matches: [] });
  const need = await getActiveNeed(c.env, user.id);
  return c.json({ matches: need ? await matchesFor(c.env, need, user.id) : [] });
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
