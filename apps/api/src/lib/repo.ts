/** D1 queries and row -> DTO mappers. Routes stay thin; SQL lives here. */
import {
  rankServices,
  type Enrollment,
  type IndustryConfig,
  type Match,
  type Me,
  type Offer,
  type Outcome,
  type Role,
  type SeekerNeed,
  type ServiceDetail,
  type ServiceSummary,
} from '@bridge/shared';
import type { Env } from '../env';

type Row = Record<string, unknown>;

export function json<T>(value: unknown, fallback: T): T {
  if (typeof value !== 'string') return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

const str = (v: unknown) => (v === null || v === undefined ? null : String(v));
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

// ── Services ────────────────────────────────────────────────────────────────

const TAKEN_STATES = "('accepted','in_progress','completed')";

export const SERVICE_SELECT = `
  SELECT s.*,
    (SELECT COUNT(*) FROM enrollments e WHERE e.service_id = s.id AND e.status IN ${TAKEN_STATES}) AS seats_taken,
    (SELECT group_concat(u.name, '|') FROM service_providers sp JOIN users u ON u.id = sp.user_id WHERE sp.service_id = s.id) AS provider_names,
    (SELECT AVG(p.rating) FROM service_providers sp JOIN profiles p ON p.user_id = sp.user_id WHERE sp.service_id = s.id) AS provider_rating
  FROM services s`;

export function mapService(r: Row): ServiceSummary {
  return {
    id: String(r.id),
    industryId: String(r.industry_id),
    serviceType: r.service_type as ServiceSummary['serviceType'],
    title: String(r.title),
    summary: String(r.summary),
    skillIds: json<string[]>(r.skills, []),
    level: r.level as ServiceSummary['level'],
    mode: r.mode as ServiceSummary['mode'],
    schedule: r.schedule as ServiceSummary['schedule'],
    duration: str(r.duration),
    location: str(r.location),
    seats: num(r.seats),
    seatsTaken: Number(r.seats_taken ?? 0),
    costModel: r.cost_model as ServiceSummary['costModel'],
    budget: str(r.budget),
    status: r.status as ServiceSummary['status'],
    providerNames: r.provider_names ? String(r.provider_names).split('|') : [],
    providerRating: r.provider_rating === null || r.provider_rating === undefined ? null : Math.round(Number(r.provider_rating) * 10) / 10,
  };
}

export interface ServiceQuery {
  industry?: string;
  type?: string;
  skill?: string;
  /** Any of these skills (track filter). */
  anySkills?: readonly string[];
  mode?: string;
  q?: string;
  statuses?: string[];
  industries?: string[] | null;
}

export async function listServices(env: Env, f: ServiceQuery): Promise<ServiceSummary[]> {
  const where: string[] = [];
  const args: unknown[] = [];
  const statuses = f.statuses ?? ['published'];
  where.push(`s.status IN (${statuses.map(() => '?').join(',')})`);
  args.push(...statuses);
  if (f.industry) (where.push('s.industry_id = ?'), args.push(f.industry));
  if (f.industries) {
    where.push(`s.industry_id IN (${f.industries.map(() => '?').join(',') || "''"})`);
    args.push(...f.industries);
  }
  if (f.type) (where.push('s.service_type = ?'), args.push(f.type));
  if (f.mode) (where.push('s.mode = ?'), args.push(f.mode));
  if (f.skill) (where.push('EXISTS (SELECT 1 FROM json_each(s.skills) WHERE value = ?)'), args.push(f.skill));
  if (f.anySkills?.length) {
    where.push(`EXISTS (SELECT 1 FROM json_each(s.skills) WHERE value IN (${f.anySkills.map(() => '?').join(',')}))`);
    args.push(...f.anySkills);
  }
  if (f.q) {
    where.push('(s.title LIKE ? OR s.summary LIKE ?)');
    args.push(`%${f.q}%`, `%${f.q}%`);
  }
  const sql = `${SERVICE_SELECT} WHERE ${where.join(' AND ')} ORDER BY s.published_at DESC, s.created_at DESC LIMIT 100`;
  const { results } = await env.DB.prepare(sql).bind(...args).all<Row>();
  return results.map(mapService);
}

export async function getService(env: Env, id: string): Promise<(ServiceSummary & Row) | null> {
  const r = await env.DB.prepare(`${SERVICE_SELECT} WHERE s.id = ?`).bind(id).first<Row>();
  return r ? { ...r, ...mapService(r) } : null;
}

export async function getServiceDetail(env: Env, id: string, userId: string | null): Promise<ServiceDetail | null> {
  const r = await env.DB.prepare(`${SERVICE_SELECT} WHERE s.id = ?`).bind(id).first<Row>();
  if (!r) return null;
  let myEnrollment: ServiceDetail['myEnrollment'] = null;
  if (userId) {
    const e = await env.DB.prepare('SELECT id, status FROM enrollments WHERE service_id = ? AND seeker_id = ?')
      .bind(id, userId)
      .first<{ id: string; status: string }>();
    if (e) myEnrollment = { id: e.id, status: e.status as NonNullable<ServiceDetail['myEnrollment']>['status'] };
  }
  return {
    ...mapService(r),
    description: String(r.description),
    targetPersona: str(r.target_persona),
    prerequisites: str(r.prerequisites),
    myEnrollment,
  };
}

export async function isServiceProvider(env: Env, serviceId: string, userId: string): Promise<boolean> {
  const r = await env.DB.prepare('SELECT 1 AS ok FROM service_providers WHERE service_id = ? AND user_id = ?')
    .bind(serviceId, userId)
    .first();
  return r !== null;
}

// ── Users ───────────────────────────────────────────────────────────────────

export async function getMe(env: Env, userId: string): Promise<Me | null> {
  const u = await env.DB.prepare(
    `SELECT u.id, u.email, u.name, p.* FROM users u LEFT JOIN profiles p ON p.user_id = u.id WHERE u.id = ?`,
  )
    .bind(userId)
    .first<Row>();
  if (!u) return null;
  const { results } = await env.DB.prepare('SELECT DISTINCT role FROM user_roles WHERE user_id = ?')
    .bind(userId)
    .all<{ role: Role }>();
  return {
    id: String(u.id),
    email: String(u.email),
    name: str(u.name),
    roles: results.map((r) => r.role),
    profile: {
      industryId: str(u.industry_id),
      headline: str(u.headline),
      location: str(u.location),
      yearsExperience: num(u.years_experience),
      currentStatus: (u.current_status ?? null) as Me['profile']['currentStatus'],
      providerType: (u.provider_type ?? null) as Me['profile']['providerType'],
      survivalStory: str(u.survival_story),
      weeklyHours: num(u.weekly_hours),
      verified: Number(u.verified ?? 0) === 1,
    },
  };
}

// ── Needs, enrollments, outcomes, offers ────────────────────────────────────

export function mapNeed(r: Row): SeekerNeed {
  return {
    id: String(r.id),
    industryId: String(r.industry_id),
    goalType: r.goal_type as SeekerNeed['goalType'],
    targetRoleId: str(r.target_role_id),
    targetSkillIds: json<string[]>(r.target_skills, []),
    urgency: r.urgency as SeekerNeed['urgency'],
    preferredMode: r.preferred_mode as SeekerNeed['preferredMode'],
    availability: json<SeekerNeed['availability']>(r.availability, ['flexible']),
    level: r.level as SeekerNeed['level'],
    notes: str(r.notes),
    createdAt: String(r.created_at),
  };
}

export async function getActiveNeed(env: Env, userId: string): Promise<SeekerNeed | null> {
  const r = await env.DB.prepare(
    'SELECT * FROM seeker_needs WHERE user_id = ? AND active = 1 ORDER BY created_at DESC LIMIT 1',
  )
    .bind(userId)
    .first<Row>();
  return r ? mapNeed(r) : null;
}

export const ENROLLMENT_SELECT = `
  SELECT e.*, s.title AS service_title, s.service_type, s.industry_id, u.name AS seeker_name
    FROM enrollments e
    JOIN services s ON s.id = e.service_id
    JOIN users u ON u.id = e.seeker_id`;

export function mapEnrollment(r: Row): Enrollment {
  return {
    id: String(r.id),
    serviceId: String(r.service_id),
    serviceTitle: String(r.service_title),
    serviceType: r.service_type as Enrollment['serviceType'],
    seekerId: String(r.seeker_id),
    seekerName: str(r.seeker_name),
    status: r.status as Enrollment['status'],
    fitScore: num(r.fit_score),
    adminNote: str(r.admin_note),
    updatedAt: String(r.updated_at),
  };
}

export async function getEnrollment(env: Env, id: string): Promise<Enrollment | null> {
  const r = await env.DB.prepare(`${ENROLLMENT_SELECT} WHERE e.id = ?`).bind(id).first<Row>();
  return r ? mapEnrollment(r) : null;
}

export function mapOutcome(r: Row): Outcome {
  return {
    id: String(r.id),
    seekerId: String(r.seeker_id),
    serviceId: str(r.service_id),
    kind: r.kind as Outcome['kind'],
    detail: str(r.detail),
    amount: num(r.amount),
    status: r.status as Outcome['status'],
    createdAt: String(r.created_at),
  };
}

export const OFFER_SELECT = `SELECT o.*, u.name AS provider_name FROM offers o JOIN users u ON u.id = o.provider_id`;

export function mapOffer(r: Row): Offer {
  return {
    id: String(r.id),
    providerId: String(r.provider_id),
    providerName: str(r.provider_name),
    industryId: String(r.industry_id),
    serviceType: r.service_type as Offer['serviceType'],
    title: String(r.title),
    description: String(r.description),
    skillIds: json<string[]>(r.skills, []),
    capacity: num(r.capacity),
    mode: r.mode as Offer['mode'],
    availability: str(r.availability),
    status: r.status as Offer['status'],
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

// ── Matching (M1) ───────────────────────────────────────────────────────────

export async function matchesFor(env: Env, need: SeekerNeed, seekerId: string): Promise<Match[]> {
  const [services, skills, industry, taken] = await Promise.all([
    listServices(env, { industry: need.industryId }),
    env.DB.prepare('SELECT id, name FROM skills').all<{ id: string; name: string }>(),
    env.DB.prepare('SELECT config FROM industries WHERE id = ?').bind(need.industryId).first<{ config: string }>(),
    env.DB.prepare('SELECT service_id FROM enrollments WHERE seeker_id = ?').bind(seekerId).all<{ service_id: string }>(),
  ]);
  const already = new Set(taken.results.map((r) => r.service_id));
  const skillNames = Object.fromEntries(skills.results.map((s) => [s.id, s.name]));
  const config = json<IndustryConfig>(industry?.config, { enabledServiceTypes: [] });
  const candidates = services.filter((s) => !already.has(s.id));
  const ranked = rankServices(need, candidates, skillNames, config.matchWeights ?? {});
  const byId = new Map(candidates.map((s) => [s.id, s]));
  return ranked.map((m) => {
    const s = byId.get(m.serviceId)!;
    return { serviceId: s.id, title: s.title, serviceType: s.serviceType, score: m.score, reasons: m.reasons };
  });
}
