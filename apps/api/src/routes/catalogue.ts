/** @feature S5 S7 C1 C2 C4 U4 CH10 */
import { Hono } from 'hono';
import { ENROLLMENT_FLOW, LISTING_TYPES, MENTOR_TYPES, OFFERING_TYPES, TRACKS, type Industry, type IndustryConfig, type Mentor, type ServiceType } from '@bridge/shared';

/** SQL list of company-listing types, built from the shared constant (closed vocabulary, not user input). */
const LISTING_SQL = LISTING_TYPES.map((t) => `'${t}'`).join(',');
import type { AppEnv } from '../env';
import { HttpError, hasRole, newId, requireRole } from '../lib/http';
import { getEnrollment, getService, getServiceDetail, isServiceProvider, json, listServices } from '../lib/repo';
import { isModuleOn } from '../lib/modules';
import { notSample } from '../lib/samples';
import { recordTransition } from '../lib/transitions';

export const catalogue = new Hono<AppEnv>();

const mapIndustry = (r: { id: string; name: string; status: string; config: string }): Industry => ({
  id: r.id,
  name: r.name,
  status: r.status as Industry['status'],
  config: json<IndustryConfig>(r.config, { enabledServiceTypes: [] }),
});

catalogue.get('/industries', async (c) => {
  const { results } = await c.env.DB.prepare(
    "SELECT * FROM industries WHERE status != 'draft' ORDER BY status = 'live' DESC, name",
  ).all<{ id: string; name: string; status: string; config: string }>();
  return c.json({ industries: results.map(mapIndustry) });
});

/** C2: taxonomy is data. Cross-industry skills (industry_id NULL) are included (C4). */
catalogue.get('/industries/:id/taxonomy', async (c) => {
  const id = c.req.param('id');
  const industry = await c.env.DB.prepare('SELECT * FROM industries WHERE id = ?')
    .bind(id)
    .first<{ id: string; name: string; status: string; config: string }>();
  if (!industry) throw new HttpError(404, 'not_found', 'Industry not found');
  const [domains, skills, links, roles] = await c.env.DB.batch<Record<string, unknown>>([
    c.env.DB.prepare('SELECT id, industry_id, name FROM domains WHERE industry_id = ? ORDER BY name').bind(id),
    c.env.DB.prepare('SELECT id, industry_id, name, trend FROM skills WHERE industry_id = ? OR industry_id IS NULL ORDER BY name').bind(id),
    c.env.DB.prepare('SELECT sd.skill_id, sd.domain_id FROM skill_domains sd JOIN domains d ON d.id = sd.domain_id WHERE d.industry_id = ?').bind(id),
    c.env.DB.prepare('SELECT * FROM role_profiles WHERE industry_id = ? ORDER BY title').bind(id),
  ]);
  const domainsBySkill = new Map<string, string[]>();
  for (const l of links!.results) {
    const list = domainsBySkill.get(String(l.skill_id)) ?? [];
    list.push(String(l.domain_id));
    domainsBySkill.set(String(l.skill_id), list);
  }
  return c.json({
    industry: mapIndustry(industry),
    domains: domains!.results.map((d) => ({ id: d.id, industryId: d.industry_id, name: d.name })),
    skills: skills!.results.map((s) => ({
      id: s.id,
      industryId: s.industry_id ?? null,
      name: s.name,
      trend: s.trend,
      domainIds: domainsBySkill.get(String(s.id)) ?? [],
    })),
    roleProfiles: roles!.results.map((r) => ({
      id: r.id,
      industryId: r.industry_id,
      title: r.title,
      level: r.level,
      requiredSkillIds: json<string[]>(r.required_skills, []),
    })),
  });
});

/**
 * Public marketplace pulse for the home page: aggregate counts only, no personal data.
 * @feature U4
 */
catalogue.get('/stats', async (c) => {
  const db = c.env.DB;
  const one = (sql: string) => db.prepare(sql).first<{ n: number }>().then((r) => r?.n ?? 0);
  // H7: public counts leave out sample accounts' rows when SAMPLE_DATA is "help-only".
  const ns = (col: string) => notSample(c.env, col);
  const [providers, seekers, services, outcomes, industries, placements, offerings, listings, batches, projects] = await Promise.all([
    one(`SELECT COUNT(DISTINCT user_id) AS n FROM user_roles WHERE role = 'provider' AND ${ns('user_id')}`),
    one(`SELECT COUNT(DISTINCT user_id) AS n FROM user_roles WHERE role = 'seeker' AND ${ns('user_id')}`),
    one(`SELECT COUNT(*) AS n FROM services WHERE status = 'published' AND ${ns('created_by')}`),
    one(`SELECT COUNT(*) AS n FROM outcomes WHERE status = 'verified' AND ${ns('seeker_id')}`),
    one("SELECT COUNT(*) AS n FROM industries WHERE status != 'draft'"),
    one(`SELECT COUNT(*) AS n FROM outcomes WHERE status = 'verified' AND kind IN ('hired','gig_completed') AND ${ns('seeker_id')}`),
    // Flowchart counts (U4, A19): published offerings vs company listings, live batches vs projects.
    one(`SELECT COUNT(*) AS n FROM services WHERE status = 'published' AND service_type NOT IN (${LISTING_SQL}) AND ${ns('created_by')}`),
    one(`SELECT COUNT(*) AS n FROM services WHERE status = 'published' AND service_type IN (${LISTING_SQL}) AND ${ns('created_by')}`),
    one(`SELECT COUNT(*) AS n FROM deliveries WHERE kind = 'batch' AND status IN ('planned','in_progress') AND ${ns('created_by')}`),
    one(`SELECT COUNT(*) AS n FROM deliveries WHERE kind = 'project' AND status IN ('planned','in_progress') AND ${ns('created_by')}`),
  ]);
  const tracks = await Promise.all(
    TRACKS.map(async (t) => ({
      id: t.id,
      services: await db
        .prepare(
          `SELECT COUNT(*) AS n FROM services s WHERE s.status = 'published' AND ${ns('s.created_by')}
             AND EXISTS (SELECT 1 FROM json_each(s.skills) WHERE value IN (${t.skills.map(() => '?').join(',')}))`,
        )
        .bind(...t.skills)
        .first<{ n: number }>()
        .then((r) => r?.n ?? 0),
    })),
  );
  c.header('Cache-Control', 'public, max-age=60');
  return c.json({ providers, seekers, publishedServices: services, verifiedOutcomes: outcomes, placements, industries, tracks, offerings, listings, batches, projects });
});

/** S5 browse/search. Only published services are public. */
catalogue.get('/services', async (c) => {
  const q = c.req.query();
  const track = TRACKS.find((t) => t.id === q.track);
  const services = await listServices(c.env, {
    industry: q.industry,
    type: q.type,
    types: q.family === 'offering' ? OFFERING_TYPES : q.family === 'listing' ? LISTING_TYPES : undefined,
    skill: q.skill,
    anySkills: track?.skills,
    mode: q.mode,
    q: q.q?.slice(0, 80),
    // CH10: filter by chapter only when the chapters module (and its tables' meaning) is on.
    chapter: isModuleOn(c.env, 'chapters') ? q.chapter?.slice(0, 64) || undefined : undefined,
  });
  return c.json({ services });
});

catalogue.get('/services/:id', async (c) => {
  const user = c.get('user');
  const service = await getServiceDetail(c.env, c.req.param('id'), user?.id ?? null);
  if (!service) throw new HttpError(404, 'not_found', 'Service not found');
  // Unpublished services are visible only to their industry's admins and their providers.
  if (service.status !== 'published') {
    const allowed =
      hasRole(user, 'admin', service.industryId) || (user !== null && (await isServiceProvider(c.env, service.id, user.id)));
    if (!allowed) throw new HttpError(404, 'not_found', 'Service not found');
  }
  return c.json({ service });
});

/** S7 enroll/apply. Creates FL3 at its initial state, or accepts an Admin recommendation. */
catalogue.post('/services/:id/enroll', async (c) => {
  const user = requireRole(c, 'seeker');
  const service = await getService(c.env, c.req.param('id'));
  if (!service || service.status !== 'published') throw new HttpError(404, 'not_found', 'Service not open for enrollment');
  // A full service still takes applications: the Admin may waitlist. Seats are enforced on acceptance.
  const existing = await c.env.DB.prepare('SELECT id, status FROM enrollments WHERE service_id = ? AND seeker_id = ?')
    .bind(service.id, user.id)
    .first<{ id: string; status: string }>();
  if (existing) {
    if (existing.status !== 'recommended') throw new HttpError(409, 'already_enrolled', 'You already applied');
    await recordTransition(c.env, { flow: ENROLLMENT_FLOW, table: 'enrollments', id: existing.id, from: 'recommended', to: 'applied', actorId: user.id });
    return c.json({ enrollment: await getEnrollment(c.env, existing.id) });
  }
  const id = newId('en');
  await c.env.DB.batch([
    c.env.DB.prepare('INSERT INTO enrollments (id, service_id, seeker_id, status) VALUES (?, ?, ?, ?)').bind(
      id,
      service.id,
      user.id,
      ENROLLMENT_FLOW.initial,
    ),
    c.env.DB.prepare('INSERT INTO audit_log (actor_id, flow, entity_id, from_state, to_state) VALUES (?, ?, ?, NULL, ?)').bind(
      user.id,
      ENROLLMENT_FLOW.id,
      id,
      ENROLLMENT_FLOW.initial,
    ),
  ]);
  return c.json({ enrollment: await getEnrollment(c.env, id) }, 201);
});

/**
 * S19 mentor directory: people delivering published mentoring, counselling or mock-interview services, with those
 * services. Only what service pages already show publicly (name and services); never contact details.
 */
catalogue.get('/mentors', async (c) => {
  const industry = c.req.query('industry')?.slice(0, 40) || null;
  const types = MENTOR_TYPES as readonly string[];
  const { results } = await c.env.DB.prepare(
    `SELECT u.id AS user_id, u.name, s.id, s.title, s.service_type, s.skills
       FROM service_providers sp JOIN users u ON u.id = sp.user_id JOIN services s ON s.id = sp.service_id
      WHERE s.status = 'published' AND s.service_type IN (${types.map(() => '?').join(',')})
        AND (? IS NULL OR s.industry_id = ?)
        AND ${notSample(c.env, 's.created_by')} AND ${notSample(c.env, 'u.id')}
      ORDER BY u.name, s.title LIMIT 300`,
  )
    .bind(...types, industry, industry)
    .all<Record<string, unknown>>();
  const byUser = new Map<string, Mentor>();
  for (const r of results) {
    const id = String(r.user_id);
    const m = byUser.get(id) ?? { userId: id, name: String(r.name ?? 'Bridge mentor'), services: [] };
    m.services.push({ id: String(r.id), title: String(r.title), serviceType: r.service_type as ServiceType, skillIds: json<string[]>(r.skills, []) });
    byUser.set(id, m);
  }
  c.header('Cache-Control', 'public, max-age=120');
  return c.json({ mentors: [...byUser.values()] });
});
