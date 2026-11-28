/**
 * Referrals module: D1 queries, privacy rules and row -> DTO mapping (ADR-020, ADR-024).
 * Workplaces never leave this file except to their owner; routing exposes counts, not names.
 *
 * @feature RF1 RF2 RF3 RF4 RF5
 */
import {
  OUTCOME_FLOW,
  PORTFOLIO_KINDS,
  ROUTE_REASONS,
  companyKey,
  type Actor,
  type PortfolioItem,
  type ReferralRequest,
  type ReferralStatus,
  type RouteReason,
  type Workplace,
} from '@bridge/shared';
import type { Env, SessionUser } from '../../env';
import { HttpError, newId } from '../../lib/http';
import { isChapterAdmin } from '../chapters/repo';

type Row = Record<string, unknown>;

const str = (v: unknown) => (v === null || v === undefined ? null : String(v));
export const MAX_LIST = 50;

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** 32 random bytes, base64url: the invite token shown once to its creator. */
export function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// ── Companies and workplaces (RF1) ──────────────────────────────────────────

/** Finds or creates the company for a typed name (matched on companyKey). */
export async function ensureCompany(env: Env, name: string): Promise<{ id: string; name: string }> {
  const key = companyKey(name);
  if (key.length < 2) throw new HttpError(422, 'invalid', 'companyName: enter the company name');
  await env.DB.prepare('INSERT OR IGNORE INTO companies (id, name, normalized_key) VALUES (?, ?, ?)')
    .bind(newId('co'), name.trim(), key)
    .run();
  const row = await env.DB.prepare('SELECT id, name FROM companies WHERE normalized_key = ?').bind(key).first<{ id: string; name: string }>();
  return row!;
}

export async function getWorkplace(env: Env, userId: string): Promise<Workplace | null> {
  const r = await env.DB.prepare(
    `SELECT w.department, w.accepts_requests, w.updated_at, c.id AS company_id, c.name AS company_name
       FROM user_workplaces w JOIN companies c ON c.id = w.company_id WHERE w.user_id = ?`,
  )
    .bind(userId)
    .first<Row>();
  if (!r) return null;
  return {
    company: { id: String(r.company_id), name: String(r.company_name) },
    department: str(r.department),
    acceptsRequests: Number(r.accepts_requests) === 1,
    updatedAt: String(r.updated_at),
  };
}

// ── Reading requests ────────────────────────────────────────────────────────

export const REQUEST_SELECT = `
  SELECT r.*, co.name AS company_name, ch.slug AS chapter_slug, ch.name AS chapter_name, ch.industry_id AS chapter_industry,
         u.name AS requester_name, pf.headline AS requester_headline, pf.years_experience AS requester_years,
         ru.name AS referrer_name
    FROM referral_requests r
    JOIN companies co ON co.id = r.company_id
    JOIN users u ON u.id = r.requester_id
    LEFT JOIN profiles pf ON pf.user_id = r.requester_id
    LEFT JOIN chapters ch ON ch.id = r.chapter_id
    LEFT JOIN users ru ON ru.id = r.referrer_id`;

export async function requestRow(env: Env, id: string): Promise<Row | null> {
  return env.DB.prepare(`${REQUEST_SELECT} WHERE r.id = ?`).bind(id).first<Row>();
}

interface Context {
  /** chapter_id -> my chapter role */
  myRoles: Map<string, string>;
  /** request_id -> my route */
  myRoutes: Map<string, { reason: RouteReason; response: 'declined' | null; seenAt: string | null }>;
  portfolios: Map<string, PortfolioItem[]>;
  reach: Map<string, { employees: number; leads: number; forwarded: number; declined: number }>;
}

/** Everything a set of requests needs about the caller, in four capped queries. */
async function loadContext(env: Env, rows: Row[], user: SessionUser): Promise<Context> {
  const ids = JSON.stringify(rows.map((r) => String(r.id)));
  const requesters = JSON.stringify([...new Set(rows.map((r) => String(r.requester_id)))]);
  const [roles, routes, portfolio, reach] = await Promise.all([
    env.DB.prepare("SELECT chapter_id, role FROM chapter_members WHERE user_id = ? AND status = 'active'").bind(user.id).all<Row>(),
    env.DB.prepare('SELECT request_id, reason, response, seen_at FROM referral_routes WHERE user_id = ? AND request_id IN (SELECT value FROM json_each(?))')
      .bind(user.id, ids)
      .all<Row>(),
    env.DB.prepare(
      `SELECT * FROM portfolio_items WHERE user_id IN (SELECT value FROM json_each(?)) ORDER BY created_at DESC LIMIT 200`,
    )
      .bind(requesters)
      .all<Row>(),
    env.DB.prepare(
      `SELECT request_id,
              SUM(CASE WHEN reason = 'employee' THEN 1 ELSE 0 END) AS employees,
              SUM(CASE WHEN reason = 'lead' THEN 1 ELSE 0 END) AS leads,
              SUM(CASE WHEN reason IN ('forwarded', 'invited', 'volunteer') THEN 1 ELSE 0 END) AS forwarded,
              SUM(CASE WHEN response = 'declined' THEN 1 ELSE 0 END) AS declined
         FROM referral_routes WHERE request_id IN (SELECT value FROM json_each(?)) GROUP BY request_id`,
    )
      .bind(ids)
      .all<Row>(),
  ]);
  const portfolios = new Map<string, PortfolioItem[]>();
  for (const p of portfolio.results) {
    const list = portfolios.get(String(p.user_id)) ?? [];
    if (list.length < 10) {
      list.push({
        id: String(p.id),
        kind: ((PORTFOLIO_KINDS as readonly string[]).includes(String(p.kind)) ? p.kind : 'link') as PortfolioItem['kind'],
        title: String(p.title),
        url: str(p.url),
        description: str(p.description),
        createdAt: String(p.created_at),
      });
    }
    portfolios.set(String(p.user_id), list);
  }
  return {
    myRoles: new Map(roles.results.map((r) => [String(r.chapter_id), String(r.role)])),
    myRoutes: new Map(
      routes.results.map((r) => [
        String(r.request_id),
        {
          reason: ((ROUTE_REASONS as readonly string[]).includes(String(r.reason)) ? r.reason : 'forwarded') as RouteReason,
          response: r.response === 'declined' ? 'declined' : null,
          seenAt: str(r.seen_at),
        },
      ]),
    ),
    portfolios,
    reach: new Map(
      reach.results.map((r) => [
        String(r.request_id),
        { employees: Number(r.employees ?? 0), leads: Number(r.leads ?? 0), forwarded: Number(r.forwarded ?? 0), declined: Number(r.declined ?? 0) },
      ]),
    ),
  };
}

/** What the caller is for one request (ADR-024). */
function relation(r: Row, user: SessionUser, ctx: Context) {
  const isAuthor = r.requester_id === user.id;
  const chapterRole = r.chapter_id ? ctx.myRoles.get(String(r.chapter_id)) : undefined;
  const isLead = chapterRole === 'lead' || chapterRole === 'co_lead';
  const isAdmin = !!r.chapter_id && isChapterAdmin(user, str(r.chapter_industry));
  const route = ctx.myRoutes.get(String(r.id)) ?? null;
  const isClaimer = r.referrer_id === user.id;
  const routedActive = !!route && route.response === null;
  const actors: Actor[] = [];
  if (isAuthor) actors.push('author');
  if (isLead) actors.push('lead');
  if (r.status === 'open' ? routedActive && !isAuthor : isClaimer) actors.push('referrer');
  const live = r.status === 'open' || r.status === 'claimed';
  return {
    isAuthor,
    isLead,
    isAdmin,
    route,
    isClaimer,
    actors,
    canView: isAuthor || isLead || isAdmin || !!route || isClaimer,
    canInvite: live && !isAuthor && (routedActive || isClaimer || isLead),
  };
}

function mapRequest(r: Row, user: SessionUser, ctx: Context): ReferralRequest | null {
  const rel = relation(r, user, ctx);
  if (!rel.canView) return null;
  const insider = rel.isAuthor || rel.isLead || rel.isAdmin;
  const showReferrer = insider || rel.isClaimer;
  return {
    id: String(r.id),
    status: String(r.status) as ReferralStatus,
    company: { id: String(r.company_id), name: String(r.company_name) },
    roleTitle: String(r.role_title),
    jobUrl: str(r.job_url),
    note: String(r.note),
    chapter: r.chapter_id ? { id: String(r.chapter_id), slug: String(r.chapter_slug), name: String(r.chapter_name) } : null,
    postId: str(r.post_id),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
    requester: {
      userId: String(r.requester_id),
      name: str(r.requester_name) ?? 'Bridge member',
      headline: str(r.requester_headline),
      yearsExperience: r.requester_years === null || r.requester_years === undefined ? null : Number(r.requester_years),
      // Shared by consent (shareProfile); the requester always sees their own.
      portfolio: rel.isAuthor || Number(r.share_profile) === 1 ? (ctx.portfolios.get(String(r.requester_id)) ?? []) : [],
    },
    referrer: showReferrer && r.referrer_id ? { userId: String(r.referrer_id), name: str(r.referrer_name) ?? 'Bridge member' } : null,
    reach: insider ? (ctx.reach.get(String(r.id)) ?? { employees: 0, leads: 0, forwarded: 0, declined: 0 }) : null,
    myRoute: rel.route,
    myActors: rel.actors,
    canInvite: rel.canInvite,
    outcomeId: str(r.outcome_id),
  };
}

/** Maps rows the caller may see; others are dropped. */
export async function mapRequests(env: Env, rows: Row[], user: SessionUser): Promise<ReferralRequest[]> {
  if (rows.length === 0) return [];
  const ctx = await loadContext(env, rows, user);
  return rows.map((r) => mapRequest(r, user, ctx)).filter((x): x is ReferralRequest => x !== null);
}

export async function getRequest(env: Env, id: string, user: SessionUser): Promise<ReferralRequest | null> {
  const row = await requestRow(env, id);
  if (!row) return null;
  return (await mapRequests(env, [row], user))[0] ?? null;
}

/** FL7 actors for the generic transition endpoint (routes/flows.ts). */
export async function referralActors(env: Env, row: Row, user: SessionUser): Promise<Actor[]> {
  const ctx = await loadContext(env, [row], user);
  return relation(row, user, ctx).actors;
}

/** RF5: `hired` creates an FL4 outcome for the requester, crediting the referrer. */
export async function recordHire(env: Env, row: Row, actorId: string): Promise<void> {
  if (row.outcome_id) return;
  const id = newId('oc');
  const detail = `Hired as ${row.role_title} at ${row.company_name} through a referral by ${str(row.referrer_name) ?? 'a Bridge member'}`;
  await env.DB.batch([
    env.DB.prepare('INSERT INTO outcomes (id, seeker_id, service_id, kind, detail, amount, status) VALUES (?, ?, NULL, ?, ?, NULL, ?)').bind(
      id,
      row.requester_id,
      'hired',
      detail,
      OUTCOME_FLOW.initial,
    ),
    env.DB.prepare('INSERT INTO audit_log (actor_id, flow, entity_id, from_state, to_state, note) VALUES (?, ?, ?, NULL, ?, ?)').bind(
      actorId,
      OUTCOME_FLOW.id,
      id,
      OUTCOME_FLOW.initial,
      `From referral ${row.id}`,
    ),
    env.DB.prepare('UPDATE referral_requests SET outcome_id = ? WHERE id = ?').bind(id, row.id),
  ]);
}
