/** Admin / Coordinator console API. @feature A1 A3 A7 A8 A9 A11 A14 A17 */
import { Hono } from 'hono';
import { OFFER_FLOW, RecommendSchema, SERVICE_FLOW, ServiceSchema, ENROLLMENT_FLOW } from '@bridge/shared';
import type { AppEnv, SessionUser } from '../env';
import { HttpError, adminIndustries, body, hasRole, newId, requireRole } from '../lib/http';
import {
  ENROLLMENT_SELECT,
  OFFER_SELECT,
  getActiveNeed,
  getEnrollment,
  getServiceDetail,
  listServices,
  mapEnrollment,
  mapOffer,
  mapOutcome,
  matchesFor,
} from '../lib/repo';

export const admin = new Hono<AppEnv>();

admin.use('*', async (c, next) => {
  requireRole(c, 'admin');
  await next();
});

/** SQL fragment + args limiting rows to the admin's industries. */
function scope(user: SessionUser, column: string): { sql: string; args: string[] } {
  const ids = adminIndustries(user);
  if (ids === null) return { sql: '1 = 1', args: [] };
  return { sql: `${column} IN (${ids.map(() => '?').join(',') || "''"})`, args: ids };
}

/** A1 offer inbox. Drafts are private to the provider and never listed. */
admin.get('/offers', async (c) => {
  const user = c.get('user')!;
  const status = c.req.query('status');
  const s = scope(user, 'o.industry_id');
  const where = [s.sql, "o.status != 'draft'"];
  const args: string[] = [...s.args];
  if (status) (where.push('o.status = ?'), args.push(status));
  const { results } = await c.env.DB.prepare(`${OFFER_SELECT} WHERE ${where.join(' AND ')} ORDER BY o.updated_at DESC`)
    .bind(...args)
    .all();
  return c.json({ offers: results.map(mapOffer) });
});

admin.get('/services', async (c) => {
  const user = c.get('user')!;
  const status = c.req.query('status');
  const services = await listServices(c.env, {
    statuses: status ? [status] : [...SERVICE_FLOW.states],
    industries: adminIndustries(user),
  });
  return c.json({ services });
});

/** A3 service builder: creates a draft service from in-design offers and converts them (FL1 -> converted). */
admin.post('/services', async (c) => {
  const user = c.get('user')!;
  const input = await body(c, ServiceSchema);
  if (!hasRole(user, 'admin', input.industryId)) throw new HttpError(403, 'forbidden', 'Not an admin for this industry');

  for (const offerId of input.offerIds) {
    const o = await c.env.DB.prepare('SELECT status, industry_id FROM offers WHERE id = ?')
      .bind(offerId)
      .first<{ status: string; industry_id: string }>();
    if (!o || o.industry_id !== input.industryId) throw new HttpError(422, 'invalid', `Offer ${offerId} not found in this industry`);
    if (o.status !== 'in_design') throw new HttpError(409, 'bad_transition', `Offer ${offerId} must be "in design" first`);
  }
  const id = newId('sv');
  const db = c.env.DB;
  await db.batch([
    db.prepare(
      `INSERT INTO services (id, industry_id, service_type, title, summary, description, target_persona, prerequisites, skills,
         level, mode, schedule, duration, location, seats, cost_model, budget, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      id, input.industryId, input.serviceType, input.title, input.summary, input.description,
      input.targetPersona ?? null, input.prerequisites ?? null, JSON.stringify(input.skillIds ?? []),
      input.level, input.mode, input.schedule, input.duration ?? null, input.location ?? null,
      input.seats ?? null, input.costModel, input.budget ?? null, SERVICE_FLOW.initial, user.id,
    ),
    ...input.providerIds.map((pid) => db.prepare('INSERT INTO service_providers (service_id, user_id) VALUES (?, ?)').bind(id, pid)),
    ...(input.offerIds ?? []).flatMap((oid) => [
      db.prepare('INSERT INTO service_offers (service_id, offer_id) VALUES (?, ?)').bind(id, oid),
      db.prepare("UPDATE offers SET status = 'converted', updated_at = datetime('now') WHERE id = ? AND status = 'in_design'").bind(oid),
      db.prepare("INSERT INTO audit_log (actor_id, flow, entity_id, from_state, to_state, note) VALUES (?, ?, ?, 'in_design', 'converted', ?)").bind(
        user.id, OFFER_FLOW.id, oid, `Built into ${id}`,
      ),
    ]),
    db.prepare('INSERT INTO audit_log (actor_id, flow, entity_id, from_state, to_state) VALUES (?, ?, ?, NULL, ?)').bind(
      user.id, SERVICE_FLOW.id, id, SERVICE_FLOW.initial,
    ),
  ]);
  return c.json({ service: await getServiceDetail(c.env, id, null) }, 201);
});

/** A7 seeker triage: most urgent first, then longest without an active enrollment. */
admin.get('/seekers', async (c) => {
  const user = c.get('user')!;
  const s = scope(user, 'p.industry_id');
  const { results } = await c.env.DB.prepare(
    `SELECT u.id, u.name, p.current_status, p.years_experience, n.goal_type, n.urgency,
            (SELECT COUNT(*) FROM enrollments e WHERE e.seeker_id = u.id AND e.status IN ('applied','accepted','in_progress','waitlisted')) AS active
       FROM users u
       JOIN user_roles r ON r.user_id = u.id AND r.role = 'seeker'
       JOIN profiles p ON p.user_id = u.id
       LEFT JOIN seeker_needs n ON n.user_id = u.id AND n.active = 1
      WHERE ${s.sql}
      ORDER BY CASE n.urgency WHEN 'high' THEN 0 WHEN 'medium' THEN 1 WHEN 'low' THEN 2 ELSE 3 END, active, u.name`,
  )
    .bind(...s.args)
    .all<Record<string, unknown>>();
  return c.json({
    seekers: results.map((r) => ({
      userId: r.id,
      name: r.name ?? null,
      currentStatus: r.current_status ?? null,
      yearsExperience: r.years_experience ?? null,
      goalType: r.goal_type ?? null,
      urgency: r.urgency ?? null,
      activeEnrollments: Number(r.active ?? 0),
    })),
  });
});

/** A8/A9 seeker 360 + ranked matches with reasons. */
admin.get('/seekers/:id/matches', async (c) => {
  const user = c.get('user')!;
  const seekerId = c.req.param('id');
  const need = await getActiveNeed(c.env, seekerId);
  if (need && !hasRole(user, 'admin', need.industryId)) throw new HttpError(403, 'forbidden', 'Not an admin for this industry');
  return c.json({ need, matches: need ? await matchesFor(c.env, need, seekerId) : [] });
});

/** A9 recommend: creates an enrollment in "recommended"; the seeker applies from their journey. */
admin.post('/recommendations', async (c) => {
  const user = c.get('user')!;
  const input = await body(c, RecommendSchema);
  const service = await getServiceDetail(c.env, input.serviceId, input.seekerId);
  if (!service || service.status !== 'published') throw new HttpError(404, 'not_found', 'Service is not published');
  if (!hasRole(user, 'admin', service.industryId)) throw new HttpError(403, 'forbidden', 'Not an admin for this industry');
  if (service.myEnrollment) throw new HttpError(409, 'already_enrolled', 'Seeker is already linked to this service');
  const need = await getActiveNeed(c.env, input.seekerId);
  const fit = need ? (await matchesFor(c.env, need, input.seekerId)).find((m) => m.serviceId === service.id)?.score ?? null : null;
  const id = newId('en');
  await c.env.DB.batch([
    c.env.DB.prepare(
      "INSERT INTO enrollments (id, service_id, seeker_id, status, recommended_by, admin_note, fit_score) VALUES (?, ?, ?, 'recommended', ?, ?, ?)",
    ).bind(id, service.id, input.seekerId, user.id, input.note ?? null, fit),
    c.env.DB.prepare("INSERT INTO audit_log (actor_id, flow, entity_id, from_state, to_state, note) VALUES (?, ?, ?, NULL, 'recommended', ?)").bind(
      user.id, ENROLLMENT_FLOW.id, id, input.note ?? null,
    ),
  ]);
  return c.json({ enrollment: await getEnrollment(c.env, id) }, 201);
});

/** A11 enrollment management list. Moves go through /api/flows/enrollment/:id/transition. */
admin.get('/enrollments', async (c) => {
  const user = c.get('user')!;
  const status = c.req.query('status');
  const s = scope(user, 's.industry_id');
  const where = [s.sql];
  const args = [...s.args];
  if (status) (where.push('e.status = ?'), args.push(status));
  const { results } = await c.env.DB.prepare(`${ENROLLMENT_SELECT} WHERE ${where.join(' AND ')} ORDER BY e.updated_at DESC LIMIT 200`)
    .bind(...args)
    .all();
  return c.json({ enrollments: results.map(mapEnrollment) });
});

/** A14 outcomes to verify. */
admin.get('/outcomes', async (c) => {
  const user = c.get('user')!;
  const status = c.req.query('status');
  const s = scope(user, 'p.industry_id');
  const where = [s.sql];
  const args = [...s.args];
  if (status) (where.push('o.status = ?'), args.push(status));
  const { results } = await c.env.DB.prepare(
    `SELECT o.* FROM outcomes o LEFT JOIN profiles p ON p.user_id = o.seeker_id WHERE ${where.join(' AND ')} ORDER BY o.created_at DESC`,
  )
    .bind(...args)
    .all();
  return c.json({ outcomes: results.map(mapOutcome) });
});

/** A17 basic report. */
admin.get('/reports/summary', async (c) => {
  const user = c.get('user')!;
  const p = scope(user, 'p.industry_id');
  const s = scope(user, 'industry_id');
  const q = (sql: string, args: string[]) => c.env.DB.prepare(sql).bind(...args).first<{ n: number }>();
  const [providers, seekers, published, enrollments, verified, awaiting] = await Promise.all([
    q(`SELECT COUNT(DISTINCT r.user_id) AS n FROM user_roles r JOIN profiles p ON p.user_id = r.user_id WHERE r.role = 'provider' AND ${p.sql}`, p.args),
    q(`SELECT COUNT(DISTINCT r.user_id) AS n FROM user_roles r JOIN profiles p ON p.user_id = r.user_id WHERE r.role = 'seeker' AND ${p.sql}`, p.args),
    q(`SELECT COUNT(*) AS n FROM services WHERE status = 'published' AND ${s.sql}`, s.args),
    q(`SELECT COUNT(*) AS n FROM enrollments e JOIN services sv ON sv.id = e.service_id WHERE ${scope(user, 'sv.industry_id').sql}`, scope(user, 'sv.industry_id').args),
    q(`SELECT COUNT(*) AS n FROM outcomes o JOIN profiles p ON p.user_id = o.seeker_id WHERE o.status = 'verified' AND ${p.sql}`, p.args),
    q(`SELECT COUNT(*) AS n FROM offers WHERE status IN ('submitted','under_review') AND ${s.sql}`, s.args),
  ]);
  // Live state distribution of every workflow (FL1-FL4), scoped to the admin's industries.
  const byState = async (sql: string, args: string[]) => {
    const { results } = await c.env.DB.prepare(sql).bind(...args).all<{ status: string; n: number }>();
    return Object.fromEntries(results.map((r) => [r.status, r.n]));
  };
  const sv = scope(user, 'sv.industry_id');
  const [offerStates, serviceStates, enrollmentStates, outcomeStates] = await Promise.all([
    byState(`SELECT status, COUNT(*) AS n FROM offers WHERE ${s.sql} GROUP BY status`, s.args),
    byState(`SELECT status, COUNT(*) AS n FROM services WHERE ${s.sql} GROUP BY status`, s.args),
    byState(`SELECT e.status, COUNT(*) AS n FROM enrollments e JOIN services sv ON sv.id = e.service_id WHERE ${sv.sql} GROUP BY e.status`, sv.args),
    byState(`SELECT o.status, COUNT(*) AS n FROM outcomes o JOIN profiles p ON p.user_id = o.seeker_id WHERE ${p.sql} GROUP BY o.status`, p.args),
  ]);
  return c.json({
    pipeline: { offer: offerStates, service: serviceStates, enrollment: enrollmentStates, outcome: outcomeStates },
    providers: providers?.n ?? 0,
    seekers: seekers?.n ?? 0,
    publishedServices: published?.n ?? 0,
    enrollments: enrollments?.n ?? 0,
    verifiedOutcomes: verified?.n ?? 0,
    offersAwaitingReview: awaiting?.n ?? 0,
  });
});
