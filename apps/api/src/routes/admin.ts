/** Facilitator console API (admin role). @feature A1 A3 A7 A8 A9 A11 A14 A17 A19 */
import { Hono } from 'hono';
import {
  DELIVERY_FLOW,
  DeliveryMembersSchema,
  DeliverySchema,
  ENROLLMENT_FLOW,
  MilestoneSchema,
  OFFER_FLOW,
  RecommendSchema,
  SERVICE_FLOW,
  ServiceSchema,
  TeamGrantSchema,
  TeamRevokeSchema,
  deliveryKindFor,
  type ServiceType,
  type Person,
  type Role,
  type TeamMember,
  type PlatformRole,
} from '@bridge/shared';
import type { AppEnv, Env, SessionUser } from '../env';
import { HttpError, adminIndustries, body, hasRole, newId, requireRole } from '../lib/http';
import { isSampleUser, notSample } from '../lib/samples';
import { isSeedAddress } from '../lib/email';
import {
  ENROLLMENT_SELECT,
  OFFER_SELECT,
  getActiveNeeds,
  getDelivery,
  getEnrollment,
  getServiceDetail,
  listServices,
  loadDeliveries,
  mapEnrollment,
  mapOffer,
  mapOutcome,
  matchesForNeeds,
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
  const where = [s.sql, "o.status != 'draft'", notSample(c.env, 'o.provider_id')];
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
       JOIN profiles p ON p.user_id = u.id
       LEFT JOIN seeker_needs n ON n.id = (
         SELECT id FROM seeker_needs WHERE user_id = u.id AND active = 1 ORDER BY horizon = 'short' DESC, created_at DESC LIMIT 1)
      WHERE ${s.sql} AND ${notSample(c.env, 'u.id')}
        -- A7: a recipient is anyone acting as one: the role, active needs, or an open application (whatever role they hold now).
        AND (EXISTS (SELECT 1 FROM user_roles r WHERE r.user_id = u.id AND r.role = 'seeker')
          OR EXISTS (SELECT 1 FROM seeker_needs x WHERE x.user_id = u.id AND x.active = 1)
          OR EXISTS (SELECT 1 FROM enrollments x WHERE x.seeker_id = u.id AND x.status IN ('recommended','applied','accepted','in_progress','waitlisted')))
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
  const needs = await getActiveNeeds(c.env, seekerId);
  const need = needs.short ?? needs.long;
  if (need && !hasRole(user, 'admin', need.industryId)) throw new HttpError(403, 'forbidden', 'Not an admin for this industry');
  return c.json({ need, needs, matches: await matchesForNeeds(c.env, needs, seekerId) });
});

/** A9 recommend: creates an enrollment in "recommended"; the seeker applies from their journey. */
admin.post('/recommendations', async (c) => {
  const user = c.get('user')!;
  const input = await body(c, RecommendSchema);
  const service = await getServiceDetail(c.env, input.serviceId, input.seekerId);
  if (!service || service.status !== 'published') throw new HttpError(404, 'not_found', 'Service is not published');
  if (!hasRole(user, 'admin', service.industryId)) throw new HttpError(403, 'forbidden', 'Not an admin for this industry');
  if (service.myEnrollment) throw new HttpError(409, 'already_enrolled', 'Seeker is already linked to this service');
  const matches = await matchesForNeeds(c.env, await getActiveNeeds(c.env, input.seekerId), input.seekerId);
  const fit = matches.find((m) => m.serviceId === service.id)?.score ?? null;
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
  const where = [s.sql, notSample(c.env, 'e.seeker_id')];
  const args = [...s.args];
  if (status) (where.push('e.status = ?'), args.push(status));
  const service = c.req.query('service');
  if (service) (where.push('e.service_id = ?'), args.push(service));
  // A19 finalize queue: accepted or started, not yet placed in a batch or project.
  if (c.req.query('unassigned') === '1') where.push("e.delivery_id IS NULL AND e.status IN ('accepted','in_progress')");
  const { results } = await c.env.DB.prepare(`${ENROLLMENT_SELECT} WHERE ${where.join(' AND ')} ORDER BY e.updated_at DESC LIMIT 200`)
    .bind(...args)
    .all();
  return c.json({ enrollments: results.map(mapEnrollment) });
});

// ── A19: finalize matches into training batches and projects (FL5) ─────────

/** Places enrollments into a delivery. Only accepted or started, unplaced enrollments of the same service move. */
async function placeEnrollments(env: Env, deliveryId: string, serviceId: string, enrollmentIds: string[]) {
  if (enrollmentIds.length === 0) return;
  const marks = enrollmentIds.map(() => '?').join(',');
  const res = await env.DB.prepare(
    `UPDATE enrollments SET delivery_id = ?, updated_at = datetime('now')
      WHERE id IN (${marks}) AND service_id = ? AND delivery_id IS NULL AND status IN ('accepted','in_progress')`,
  )
    .bind(deliveryId, ...enrollmentIds, serviceId)
    .run();
  if (res.meta.changes !== enrollmentIds.length) {
    throw new HttpError(409, 'not_placeable', 'Some job seekers are not accepted for this service, or are already in a batch or project');
  }
}

async function deliveryScope(env: Env, user: SessionUser, id: string) {
  const d = await env.DB.prepare('SELECT service_id, industry_id, status FROM deliveries WHERE id = ?')
    .bind(id)
    .first<{ service_id: string; industry_id: string; status: string }>();
  if (!d) throw new HttpError(404, 'not_found', 'Batch or project not found');
  if (!hasRole(user, 'admin', d.industry_id)) throw new HttpError(403, 'forbidden', 'Not a facilitator for this industry');
  if (d.status === 'completed' || d.status === 'cancelled') throw new HttpError(409, 'closed', `This batch or project is ${d.status}`);
  return d;
}

admin.get('/deliveries', async (c) => {
  const user = c.get('user')!;
  const s = scope(user, 'd.industry_id');
  const where = [s.sql];
  const args: string[] = [...s.args];
  const kind = c.req.query('kind');
  if (kind) (where.push('d.kind = ?'), args.push(kind));
  return c.json({ deliveries: await loadDeliveries(c.env, where.join(' AND '), args, true) });
});

/** Create a training batch (offerings) or a project (company listings) with its timeline and members. */
admin.post('/deliveries', async (c) => {
  const user = c.get('user')!;
  const input = await body(c, DeliverySchema);
  const sv = await c.env.DB.prepare('SELECT industry_id, service_type, status FROM services WHERE id = ?')
    .bind(input.serviceId)
    .first<{ industry_id: string; service_type: ServiceType; status: string }>();
  if (!sv) throw new HttpError(404, 'not_found', 'Service not found');
  if (!hasRole(user, 'admin', sv.industry_id)) throw new HttpError(403, 'forbidden', 'Not a facilitator for this industry');
  if (!['published', 'enrollment_closed', 'in_delivery'].includes(sv.status)) {
    throw new HttpError(409, 'not_live', 'Only a published service can run a batch or project');
  }
  const id = newId('dl');
  const db = c.env.DB;
  await db.batch([
    db.prepare(
      `INSERT INTO deliveries (id, service_id, industry_id, kind, title, starts_on, ends_on, notes, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(id, input.serviceId, sv.industry_id, deliveryKindFor(sv.service_type), input.title, input.startsOn, input.endsOn,
      input.notes ?? null, DELIVERY_FLOW.initial, user.id),
    ...(input.milestones ?? []).map((m, i) =>
      db.prepare('INSERT INTO delivery_milestones (id, delivery_id, title, due_on, position) VALUES (?, ?, ?, ?, ?)').bind(
        newId('ms'), id, m.title, m.dueOn, i,
      ),
    ),
    db.prepare('INSERT INTO audit_log (actor_id, flow, entity_id, from_state, to_state) VALUES (?, ?, ?, NULL, ?)').bind(
      user.id, DELIVERY_FLOW.id, id, DELIVERY_FLOW.initial,
    ),
  ]);
  try {
    await placeEnrollments(c.env, id, input.serviceId, input.enrollmentIds ?? []);
  } catch (err) {
    // Keep the create atomic from the caller's point of view: no empty batch left behind.
    await db.batch([
      db.prepare('DELETE FROM delivery_milestones WHERE delivery_id = ?').bind(id),
      db.prepare('UPDATE enrollments SET delivery_id = NULL WHERE delivery_id = ?').bind(id),
      db.prepare('DELETE FROM deliveries WHERE id = ?').bind(id),
      db.prepare("DELETE FROM audit_log WHERE flow = 'delivery' AND entity_id = ?").bind(id),
    ]);
    throw err;
  }
  return c.json({ delivery: await getDelivery(c.env, id, true) }, 201);
});

admin.post('/deliveries/:id/members', async (c) => {
  const user = c.get('user')!;
  const id = c.req.param('id');
  const d = await deliveryScope(c.env, user, id);
  const { enrollmentIds } = await body(c, DeliveryMembersSchema);
  await placeEnrollments(c.env, id, d.service_id, enrollmentIds);
  return c.json({ delivery: await getDelivery(c.env, id, true) });
});

admin.post('/deliveries/:id/milestones', async (c) => {
  const user = c.get('user')!;
  const id = c.req.param('id');
  await deliveryScope(c.env, user, id);
  const m = await body(c, MilestoneSchema);
  const n = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM delivery_milestones WHERE delivery_id = ?').bind(id).first<{ n: number }>();
  if ((n?.n ?? 0) >= 20) throw new HttpError(409, 'limit', 'A timeline holds up to 20 milestones');
  await c.env.DB.prepare('INSERT INTO delivery_milestones (id, delivery_id, title, due_on, position) VALUES (?, ?, ?, ?, ?)')
    .bind(newId('ms'), id, m.title, m.dueOn, n?.n ?? 0)
    .run();
  return c.json({ delivery: await getDelivery(c.env, id, true) }, 201);
});

/** A14 outcomes to verify. */
admin.get('/outcomes', async (c) => {
  const user = c.get('user')!;
  const status = c.req.query('status');
  const s = scope(user, 'p.industry_id');
  const where = [s.sql, notSample(c.env, 'o.seeker_id')];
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
  // H7: no sample rows in the facilitator's figures either.
  const ns = (col: string) => notSample(c.env, col);
  const [providers, seekers, published, enrollments, verified, awaiting] = await Promise.all([
    q(`SELECT COUNT(DISTINCT r.user_id) AS n FROM user_roles r JOIN profiles p ON p.user_id = r.user_id WHERE r.role = 'provider' AND ${p.sql} AND ${ns('r.user_id')}`, p.args),
    q(`SELECT COUNT(DISTINCT r.user_id) AS n FROM user_roles r JOIN profiles p ON p.user_id = r.user_id WHERE r.role = 'seeker' AND ${p.sql} AND ${ns('r.user_id')}`, p.args),
    q(`SELECT COUNT(*) AS n FROM services WHERE status = 'published' AND ${s.sql} AND ${ns('created_by')}`, s.args),
    q(`SELECT COUNT(*) AS n FROM enrollments e JOIN services sv ON sv.id = e.service_id WHERE ${scope(user, 'sv.industry_id').sql} AND ${ns('e.seeker_id')}`, scope(user, 'sv.industry_id').args),
    q(`SELECT COUNT(*) AS n FROM outcomes o JOIN profiles p ON p.user_id = o.seeker_id WHERE o.status = 'verified' AND ${p.sql} AND ${ns('o.seeker_id')}`, p.args),
    q(`SELECT COUNT(*) AS n FROM offers WHERE status IN ('submitted','under_review') AND ${s.sql} AND ${ns('provider_id')}`, s.args),
  ]);
  // Live state distribution of each v2 workflow (FL1-FL5), scoped to the admin's industries.
  const byState = async (sql: string, args: string[]) => {
    const { results } = await c.env.DB.prepare(sql).bind(...args).all<{ status: string; n: number }>();
    return Object.fromEntries(results.map((r) => [r.status, r.n]));
  };
  const sv = scope(user, 'sv.industry_id');
  const d = scope(user, 'industry_id');
  const [offerStates, serviceStates, enrollmentStates, outcomeStates, deliveryStates, finalize] = await Promise.all([
    byState(`SELECT status, COUNT(*) AS n FROM offers WHERE ${s.sql} AND ${ns('provider_id')} GROUP BY status`, s.args),
    byState(`SELECT status, COUNT(*) AS n FROM services WHERE ${s.sql} AND ${ns('created_by')} GROUP BY status`, s.args),
    byState(`SELECT e.status, COUNT(*) AS n FROM enrollments e JOIN services sv ON sv.id = e.service_id WHERE ${sv.sql} AND ${ns('e.seeker_id')} GROUP BY e.status`, sv.args),
    byState(`SELECT o.status, COUNT(*) AS n FROM outcomes o JOIN profiles p ON p.user_id = o.seeker_id WHERE ${p.sql} AND ${ns('o.seeker_id')} GROUP BY o.status`, p.args),
    byState(`SELECT status, COUNT(*) AS n FROM deliveries WHERE ${d.sql} AND ${ns('created_by')} GROUP BY status`, d.args),
    q(
      `SELECT COUNT(*) AS n FROM enrollments e JOIN services sv ON sv.id = e.service_id
        WHERE e.delivery_id IS NULL AND e.status IN ('accepted','in_progress') AND ${sv.sql} AND ${ns('e.seeker_id')}`,
      sv.args,
    ),
  ]);
  return c.json({
    pipeline: { offer: offerStates, service: serviceStates, enrollment: enrollmentStates, outcome: outcomeStates, delivery: deliveryStates },
    providers: providers?.n ?? 0,
    seekers: seekers?.n ?? 0,
    publishedServices: published?.n ?? 0,
    enrollments: enrollments?.n ?? 0,
    verifiedOutcomes: verified?.n ?? 0,
    offersAwaitingReview: awaiting?.n ?? 0,
    awaitingFinalize: finalize?.n ?? 0,
  });
});

// ── Platform team (A20) ─────────────────────────────────────────────────────
// Super admins appoint super admins and facilitators by email. The person signs up first; a grant works on their
// next request. Every change is written to audit_log. Sample accounts can never be appointed.

/** SQL: the user in `col` is a real (non-sample) account, whatever SAMPLE_DATA says. */
const isRealUser = (env: Env, col: string) => `NOT ${isSampleUser(env, col)}`;

async function team(env: Env): Promise<TeamMember[]> {
  const { results } = await env.DB.prepare(
    `SELECT r.user_id, r.role, r.industry_id, u.name, u.email
       FROM user_roles r JOIN users u ON u.id = r.user_id
      WHERE r.role IN ('super_admin', 'admin') AND ${notSample(env, 'u.id')}
      ORDER BY r.role = 'super_admin' DESC, u.name, u.email LIMIT 200`,
  ).all<{ user_id: string; role: PlatformRole; industry_id: string; name: string | null; email: string }>();
  return results.map((r) => ({ userId: r.user_id, name: r.name, email: r.email, role: r.role, industryId: r.industry_id }));
}

admin.get('/team', async (c) => {
  requireRole(c, 'super_admin');
  return c.json({ team: await team(c.env) });
});

admin.post('/team', async (c) => {
  const me = requireRole(c, 'super_admin');
  const input = await body(c, TeamGrantSchema);
  if (isSeedAddress(c.env, input.email)) throw new HttpError(422, 'invalid', 'email: sample accounts cannot join the team');
  const target = await c.env.DB.prepare('SELECT id FROM users WHERE lower(email) = ?').bind(input.email).first<{ id: string }>();
  if (!target) throw new HttpError(404, 'not_found', 'No account with this email yet. Ask them to sign up first, then add them.');
  const industryId = input.role === 'super_admin' ? '*' : input.industryId;
  if (industryId !== '*' && !(await c.env.DB.prepare('SELECT 1 FROM industries WHERE id = ?').bind(industryId).first())) {
    throw new HttpError(422, 'invalid', 'industryId: unknown industry');
  }
  await c.env.DB.batch([
    c.env.DB.prepare('INSERT OR IGNORE INTO user_roles (user_id, role, industry_id) VALUES (?, ?, ?)').bind(target.id, input.role, industryId),
    c.env.DB.prepare("INSERT INTO audit_log (actor_id, flow, entity_id, to_state, note) VALUES (?, 'team', ?, ?, ?)")
      .bind(me.id, target.id, `grant_${input.role}`, `industry ${industryId}`),
  ]);
  return c.json({ team: await team(c.env) }, 201);
});

admin.post('/team/revoke', async (c) => {
  const me = requireRole(c, 'super_admin');
  const input = await body(c, TeamRevokeSchema);
  if (input.role === 'super_admin') {
    if (input.userId === me.id) throw new HttpError(409, 'self', 'You cannot remove your own super admin role. Ask another super admin.');
    const others = await c.env.DB.prepare(
      `SELECT COUNT(*) AS n FROM user_roles WHERE role = 'super_admin' AND user_id != ? AND ${isRealUser(c.env, 'user_id')}`,
    ).bind(input.userId).first<{ n: number }>();
    if ((others?.n ?? 0) === 0) throw new HttpError(409, 'last', 'Bridge needs at least one super admin.');
  }
  const res = await c.env.DB.prepare('DELETE FROM user_roles WHERE user_id = ? AND role = ? AND industry_id = ?')
    .bind(input.userId, input.role, input.industryId)
    .run();
  if (res.meta.changes === 0) throw new HttpError(404, 'not_found', 'That person does not have this role');
  await c.env.DB.prepare("INSERT INTO audit_log (actor_id, flow, entity_id, to_state, note) VALUES (?, 'team', ?, ?, ?)")
    .bind(me.id, input.userId, `revoke_${input.role}`, `industry ${input.industryId}`)
    .run();
  return c.json({ team: await team(c.env) });
});

// ── People directory (A21) ──────────────────────────────────────────────────
// Every real account a facilitator may serve (super admins: all; facilitators: their industries plus people who have
// not chosen one yet), newest first, with what each has done and what waits for a facilitator. Capped at 500.

const counts = (v: unknown): Record<string, number> =>
  Object.fromEntries(
    String(v ?? '')
      .split(',')
      .filter(Boolean)
      .map((pair) => pair.split(':'))
      .map(([k, n]) => [k!, Number(n)]),
  );

admin.get('/people', async (c) => {
  const user = c.get('user')!;
  const ids = adminIndustries(user);
  const scopeSql = ids === null ? '1 = 1' : `(p.industry_id IS NULL OR p.industry_id IN (${ids.map(() => '?').join(',') || "''"}))`;
  const { results } = await c.env.DB.prepare(
    `SELECT u.id, u.name, u.email, u.created_at, p.industry_id, p.user_id IS NOT NULL AS onboarded,
            (SELECT group_concat(role) FROM user_roles r WHERE r.user_id = u.id) AS roles,
            (SELECT group_concat(status || ':' || n) FROM (SELECT status, COUNT(*) AS n FROM offers WHERE provider_id = u.id GROUP BY status)) AS offers,
            (SELECT group_concat(goal_type) FROM seeker_needs WHERE user_id = u.id AND active = 1) AS needs,
            (SELECT group_concat(status || ':' || n) FROM (SELECT status, COUNT(*) AS n FROM enrollments WHERE seeker_id = u.id GROUP BY status)) AS applications,
            (SELECT json_group_array(json_object('slug', ch.slug, 'name', ch.name, 'hidden', ${isSampleUser(c.env, 'ch.proposed_by')}))
               FROM chapter_members m JOIN chapters ch ON ch.id = m.chapter_id WHERE m.user_id = u.id AND m.status = 'active') AS chapters
       FROM users u LEFT JOIN profiles p ON p.user_id = u.id
      WHERE ${notSample(c.env, 'u.id')} AND ${scopeSql}
        AND NOT EXISTS (SELECT 1 FROM user_roles r WHERE r.user_id = u.id AND r.role IN ('admin', 'super_admin'))
      ORDER BY u.created_at DESC LIMIT 500`,
  )
    .bind(...(ids ?? []))
    .all<Record<string, unknown>>();
  const people: Person[] = results.map((r) => {
    const offers = counts(r.offers);
    const applications = counts(r.applications);
    return {
      id: String(r.id),
      name: (r.name as string | null) ?? null,
      email: String(r.email),
      roles: String(r.roles ?? '').split(',').filter(Boolean) as Role[],
      industryId: (r.industry_id as string | null) ?? null,
      onboarded: Number(r.onboarded) === 1,
      joinedAt: String(r.created_at),
      offers,
      needs: String(r.needs ?? '').split(',').filter(Boolean),
      applications,
      chapters: (JSON.parse(String(r.chapters ?? '[]')) as { slug: string; name: string; hidden: number }[]).map((ch) => ({ ...ch, hidden: Number(ch.hidden) === 1 })),
      waiting: (offers.submitted ?? 0) + (offers.under_review ?? 0) + (applications.applied ?? 0),
    };
  });
  return c.json({ people });
});
