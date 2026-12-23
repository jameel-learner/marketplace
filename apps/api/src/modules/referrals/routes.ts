/**
 * Referrals module routes, mounted at /api/referrals and guarded by MODULES (ADR-017, ADR-024).
 * Lifecycle moves (claim, release, referred, interviewing, hired, not selected, closed) go
 * through POST /api/flows/referral/:id/transition (FL7), never through this file.
 *
 * @feature RF1 RF2 RF3 RF4 RF5 RF6
 */
import { Hono } from 'hono';
import {
  AcceptInviteSchema,
  AskReferrerSchema,
  REFERRAL_FLOW,
  REFERRAL_LIMITS,
  ReferralRequestSchema,
  WorkplaceSchema,
  companyKey,
  type InvitePreview,
} from '@bridge/shared';
import type { AppEnv, Env } from '../../env';
import { HttpError, body, newId, requireUser } from '../../lib/http';
import { notSample, samplesHidden } from '../../lib/samples';
import { activeSuspension, ensurePrinciplesAccepted, joinStatement, memberRole } from '../chapters/repo';
import {
  MAX_LIST,
  REQUEST_SELECT,
  ensureCompany,
  getRequest,
  getWorkplace,
  mapRequests,
  newToken,
  requestRow,
  sha256Hex,
} from './repo';
import { canSuggest, isCandidate, suggestReferrers } from './suggest';

export const referrals = new Hono<AppEnv>();

// ── Workplace (RF1) ─────────────────────────────────────────────────────────

referrals.get('/workplace', async (c) => {
  const user = requireUser(c);
  return c.json({ workplace: await getWorkplace(c.env, user.id) });
});

referrals.put('/workplace', async (c) => {
  const user = requireUser(c);
  const input = await body(c, WorkplaceSchema);
  if (input.companyName === null) {
    await c.env.DB.prepare('DELETE FROM user_workplaces WHERE user_id = ?').bind(user.id).run();
    return c.json({ workplace: null });
  }
  const company = await ensureCompany(c.env, input.companyName);
  await c.env.DB.prepare(
    `INSERT INTO user_workplaces (user_id, company_id, department, accepts_requests) VALUES (?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET company_id = excluded.company_id, department = excluded.department,
       accepts_requests = excluded.accepts_requests, updated_at = datetime('now')`,
  )
    .bind(user.id, company.id, input.department, input.acceptsRequests ? 1 : 0)
    .run();
  return c.json({ workplace: await getWorkplace(c.env, user.id) });
});

/** Company names for the picker (never who works there). */
referrals.get('/companies', async (c) => {
  requireUser(c);
  const q = companyKey(c.req.query('q') ?? '');
  if (q.length < 2) return c.json({ companies: [] });
  // H7: with samples hidden, only companies a real person works at or asked about are suggested.
  const real = samplesHidden(c.env)
    ? ` AND (EXISTS (SELECT 1 FROM user_workplaces w WHERE w.company_id = companies.id AND ${notSample(c.env, 'w.user_id')})
          OR EXISTS (SELECT 1 FROM referral_requests r WHERE r.company_id = companies.id AND ${notSample(c.env, 'r.requester_id')}))`
    : '';
  const { results } = await c.env.DB.prepare(`SELECT id, name FROM companies WHERE normalized_key LIKE ?${real} ORDER BY name LIMIT 20`)
    .bind(`%${q}%`)
    .all<{ id: string; name: string }>();
  return c.json({ companies: results });
});

// ── Asking (RF2) and routing (RF3) ──────────────────────────────────────────

referrals.post('/', async (c) => {
  const user = requireUser(c);
  const input = await body(c, ReferralRequestSchema);

  const counts = await c.env.DB.prepare(
    `SELECT SUM(CASE WHEN status IN ('open', 'claimed') THEN 1 ELSE 0 END) AS active,
            SUM(CASE WHEN created_at > datetime('now', '-1 day') THEN 1 ELSE 0 END) AS today
       FROM referral_requests WHERE requester_id = ?`,
  )
    .bind(user.id)
    .first<{ active: number | null; today: number | null }>();
  if ((counts?.active ?? 0) >= REFERRAL_LIMITS.activePerPerson) {
    throw new HttpError(409, 'limit', `You already have ${REFERRAL_LIMITS.activePerPerson} open referral requests. Close one first.`);
  }
  if ((counts?.today ?? 0) >= REFERRAL_LIMITS.newPerDay) throw new HttpError(429, 'rate_limited', 'You have reached today’s limit of referral requests.');

  let chapter: { id: string; name: string; status: string } | null = null;
  if (input.chapterId) {
    chapter = await c.env.DB.prepare('SELECT id, name, status FROM chapters WHERE id = ? OR slug = ?')
      .bind(input.chapterId, input.chapterId)
      .first<{ id: string; name: string; status: string }>();
    if (!chapter || !(await memberRole(c.env, chapter.id, user.id))) {
      throw new HttpError(422, 'invalid', 'chapterId: choose a chapter you belong to');
    }
  }
  if (input.postInChapter) {
    if (!chapter) throw new HttpError(422, 'invalid', 'postInChapter: choose a chapter to post in');
    if (chapter.status !== 'active') throw new HttpError(409, 'chapter_inactive', 'That chapter is paused, so you cannot post in it');
    // CH13: a forum suspension also blocks the referral post (ADR-026); the request itself is still allowed.
    if (await activeSuspension(c.env, user.id, chapter.id)) {
      throw new HttpError(403, 'suspended', 'You are suspended from writing in this chapter forum; send the request without posting it');
    }
    await ensurePrinciplesAccepted(c.env, user.id);
  }

  const company = await ensureCompany(c.env, input.companyName);
  const id = newId('rr');
  const postId = input.postInChapter ? newId('po') : null;

  // RF3: everyone at the company who accepts requests, plus the chapter's (or my chapters') leads.
  const { results: employees } = await c.env.DB.prepare(
    `SELECT user_id FROM user_workplaces WHERE company_id = ? AND accepts_requests = 1 AND user_id != ? AND ${notSample(c.env, 'user_id')} LIMIT ${REFERRAL_LIMITS.maxEmployeeRoutes}`,
  )
    .bind(company.id, user.id)
    .all<{ user_id: string }>();
  const { results: leads } = chapter
    ? await c.env.DB.prepare(
        `SELECT DISTINCT user_id FROM chapter_members WHERE chapter_id = ? AND status = 'active' AND role IN ('lead', 'co_lead') AND user_id != ?
          LIMIT ${REFERRAL_LIMITS.maxLeadRoutes}`,
      )
        .bind(chapter.id, user.id)
        .all<{ user_id: string }>()
    : await c.env.DB.prepare(
        `SELECT DISTINCT m.user_id FROM chapter_members m
          WHERE m.status = 'active' AND m.role = 'lead' AND m.user_id != ?1
            AND m.chapter_id IN (SELECT chapter_id FROM chapter_members WHERE user_id = ?1 AND status = 'active')
          LIMIT ${REFERRAL_LIMITS.maxLeadRoutes}`,
      )
        .bind(user.id)
        .all<{ user_id: string }>();
  const employeeIds = new Set(employees.map((e) => e.user_id));
  const leadIds = leads.map((l) => l.user_id).filter((u) => !employeeIds.has(u));

  const db = c.env.DB;
  await db.batch([
    ...(postId && chapter
      ? [
          db.prepare("INSERT INTO posts (id, chapter_id, author_id, kind, title, body, anonymous) VALUES (?, ?, ?, 'referral', ?, ?, 0)").bind(
            postId,
            chapter.id,
            user.id,
            `Referral: ${input.roleTitle} at ${company.name}`.slice(0, 140),
            input.note,
          ),
        ]
      : []),
    // A new request starts in FL7's initial state; every later move goes through recordTransition.
    db.prepare(
      `INSERT INTO referral_requests (id, requester_id, chapter_id, post_id, company_id, role_title, job_url, note, share_profile, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
    ).bind(id, user.id, chapter?.id ?? null, postId, company.id, input.roleTitle, input.jobUrl, input.note, REFERRAL_FLOW.initial),
    db.prepare('INSERT INTO audit_log (actor_id, flow, entity_id, from_state, to_state) VALUES (?, ?, ?, NULL, ?)').bind(
      user.id,
      REFERRAL_FLOW.id,
      id,
      REFERRAL_FLOW.initial,
    ),
    ...[...employeeIds].map((u) => db.prepare("INSERT INTO referral_routes (request_id, user_id, reason) VALUES (?, ?, 'employee')").bind(id, u)),
    ...leadIds.map((u) => db.prepare("INSERT INTO referral_routes (request_id, user_id, reason) VALUES (?, ?, 'lead')").bind(id, u)),
  ]);
  return c.json({ referral: await getRequest(c.env, id, user) }, 201);
});

// ── Lists ───────────────────────────────────────────────────────────────────

referrals.get('/mine', async (c) => {
  const user = requireUser(c);
  const { results } = await c.env.DB.prepare(`${REQUEST_SELECT} WHERE r.requester_id = ? ORDER BY r.updated_at DESC LIMIT ${MAX_LIST}`)
    .bind(user.id)
    .all();
  return c.json({ referrals: await mapRequests(c.env, results, user) });
});

/** Requests routed to me (not declined) and those I took on. */
referrals.get('/inbox', async (c) => {
  const user = requireUser(c);
  const { results } = await c.env.DB.prepare(
    `${REQUEST_SELECT}
      WHERE r.referrer_id = ?1
         OR (r.status = 'open' AND r.id IN (SELECT request_id FROM referral_routes WHERE user_id = ?1 AND response IS NULL))
      ORDER BY r.updated_at DESC LIMIT ${MAX_LIST}`,
  )
    .bind(user.id)
    .all();
  return c.json({ referrals: await mapRequests(c.env, results, user) });
});

/** RF4: open requests in chapters I lead that reached nobody at the company. */
referrals.get('/connector', async (c) => {
  const user = requireUser(c);
  const { results } = await c.env.DB.prepare(
    `${REQUEST_SELECT}
      WHERE r.status = 'open'
        AND r.chapter_id IN (SELECT chapter_id FROM chapter_members WHERE user_id = ? AND status = 'active' AND role IN ('lead', 'co_lead'))
        AND NOT EXISTS (SELECT 1 FROM referral_routes x WHERE x.request_id = r.id AND x.reason != 'lead' AND x.response IS NULL)
      ORDER BY r.created_at LIMIT ${MAX_LIST}`,
  )
    .bind(user.id)
    .all();
  return c.json({ referrals: await mapRequests(c.env, results, user) });
});

// ── Invite links (RF3 forward, RF4 connector) ───────────────────────────────

async function inviteRow(c: { env: Env }, token: string) {
  return c.env.DB.prepare(
    `SELECT i.*, r.status AS request_status, r.requester_id, r.chapter_id, r.role_title, co.name AS company_name,
            ch.slug AS chapter_slug, ch.name AS chapter_name, u.name AS invited_by
       FROM referral_invites i
       JOIN referral_requests r ON r.id = i.request_id
       JOIN companies co ON co.id = r.company_id
       JOIN users u ON u.id = i.created_by
       LEFT JOIN chapters ch ON ch.id = r.chapter_id
      WHERE i.token_hash = ?`,
  )
    .bind(await sha256Hex(token))
    .first<Record<string, unknown>>();
}

const usable = (i: Record<string, unknown>) =>
  !i.used_by && String(i.expires_at) > new Date().toISOString().replace('T', ' ').slice(0, 19) && (i.request_status === 'open' || i.request_status === 'claimed');

referrals.get('/invites/:token', async (c) => {
  const i = await inviteRow(c, c.req.param('token'));
  if (!i) throw new HttpError(404, 'not_found', 'This invite link is not valid');
  const invite: InvitePreview = {
    company: String(i.company_name),
    roleTitle: String(i.role_title),
    chapter: i.chapter_id ? { slug: String(i.chapter_slug), name: String(i.chapter_name) } : null,
    invitedBy: String(i.invited_by ?? 'A Bridge member').split(' ')[0] ?? 'A Bridge member',
    expiresAt: String(i.expires_at),
    usable: usable(i),
  };
  return c.json({ invite });
});

referrals.post('/invites/:token/accept', async (c) => {
  const user = requireUser(c);
  const input = await body(c, AcceptInviteSchema);
  const i = await inviteRow(c, c.req.param('token'));
  if (!i) throw new HttpError(404, 'not_found', 'This invite link is not valid');
  if (!usable(i)) throw new HttpError(409, 'invite_used', 'This invite link has been used, has expired, or the request is closed');
  if (i.requester_id === user.id) throw new HttpError(409, 'own_request', 'This is your own request');
  if (i.created_by === user.id) throw new HttpError(409, 'own_invite', 'Send this link to someone else');
  if (i.chapter_id) await ensurePrinciplesAccepted(c.env, user.id, input.acceptPrinciplesVersion);
  const claim = await c.env.DB.prepare("UPDATE referral_invites SET used_by = ?, used_at = datetime('now') WHERE id = ? AND used_by IS NULL")
    .bind(user.id, i.id)
    .run();
  if (claim.meta.changes !== 1) throw new HttpError(409, 'invite_used', 'This invite link has just been used');
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO referral_routes (request_id, user_id, reason, forwarded_by) VALUES (?, ?, ?, ?)
       ON CONFLICT(request_id, user_id) DO UPDATE SET response = NULL`,
    ).bind(i.request_id, user.id, i.reason, i.created_by),
    ...(i.chapter_id ? [joinStatement(c.env, String(i.chapter_id), user.id)] : []),
  ]);
  return c.json({ referral: await getRequest(c.env, String(i.request_id), user) });
});

// ── One request ─────────────────────────────────────────────────────────────

/** The request behind a `referral` forum post, and whether the caller may offer to refer. */
referrals.get('/by-post/:postId', async (c) => {
  const user = requireUser(c);
  const row = await c.env.DB.prepare(`${REQUEST_SELECT} WHERE r.post_id = ?`).bind(c.req.param('postId')).first();
  if (!row) return c.json({ referral: null, canVolunteer: false, requestId: null });
  const [referral] = await mapRequests(c.env, [row], user);
  const canVolunteer =
    row.status === 'open' &&
    row.requester_id !== user.id &&
    !referral?.myRoute &&
    !!row.chapter_id &&
    !!(await memberRole(c.env, String(row.chapter_id), user.id));
  return c.json({ referral: referral ?? null, canVolunteer, requestId: String(row.id) });
});

referrals.get('/:id', async (c) => {
  const user = requireUser(c);
  const referral = await getRequest(c.env, c.req.param('id'), user);
  if (!referral) throw new HttpError(404, 'not_found', 'Referral request not found');
  if (referral.myRoute && !referral.myRoute.seenAt) {
    await c.env.DB.prepare("UPDATE referral_routes SET seen_at = datetime('now') WHERE request_id = ? AND user_id = ?")
      .bind(referral.id, user.id)
      .run();
  }
  return c.json({ referral });
});

/** A routed person lets it go (it stays open for the others). */
referrals.post('/:id/decline', async (c) => {
  const user = requireUser(c);
  const id = c.req.param('id');
  const res = await c.env.DB.prepare(
    `UPDATE referral_routes SET response = 'declined', seen_at = COALESCE(seen_at, datetime('now'))
      WHERE request_id = ? AND user_id = ? AND response IS NULL
        AND (SELECT status FROM referral_requests WHERE id = ?) = 'open'`,
  )
    .bind(id, user.id, id)
    .run();
  if (res.meta.changes !== 1) throw new HttpError(409, 'not_routed', 'This request is not waiting for you');
  return c.json({ referral: await getRequest(c.env, id, user) });
});

/** A chapter member offers to refer from the linked forum post. */
referrals.post('/:id/volunteer', async (c) => {
  const user = requireUser(c);
  const row = await requestRow(c.env, c.req.param('id'));
  if (!row || !row.post_id || !row.chapter_id) throw new HttpError(404, 'not_found', 'Referral request not found');
  if (row.status !== 'open') throw new HttpError(409, 'not_open', 'This request is no longer open');
  if (row.requester_id === user.id) throw new HttpError(409, 'own_request', 'This is your own request');
  if (!(await memberRole(c.env, String(row.chapter_id), user.id))) throw new HttpError(403, 'members_only', 'Join the chapter to help');
  await c.env.DB.prepare("INSERT OR IGNORE INTO referral_routes (request_id, user_id, reason) VALUES (?, ?, 'volunteer')")
    .bind(row.id, user.id)
    .run();
  return c.json({ referral: await getRequest(c.env, String(row.id), user) });
});

/** RF6 (ADR-028): members the request's chapter leads might ask, with reasons. Open requests with a chapter only. */
referrals.get('/:id/suggestions', async (c) => {
  const user = requireUser(c);
  const row = await requestRow(c.env, c.req.param('id'));
  if (!row) throw new HttpError(404, 'not_found', 'Referral request not found');
  if (!(await canSuggest(c.env, row, user))) throw new HttpError(403, 'forbidden', 'Suggestions are for the chapter leads of this request');
  if (row.status !== 'open') return c.json({ suggestions: [] });
  return c.json({ suggestions: await suggestReferrers(c.env, row) });
});

/** RF6: a chapter lead asks a member to help; the request is routed to them (reason `invited`). */
referrals.post('/:id/ask', async (c) => {
  const user = requireUser(c);
  const { userId } = await body(c, AskReferrerSchema);
  const row = await requestRow(c.env, c.req.param('id'));
  if (!row) throw new HttpError(404, 'not_found', 'Referral request not found');
  if (!(await canSuggest(c.env, row, user))) throw new HttpError(403, 'forbidden', 'Only the chapter leads of this request can ask members');
  if (row.status !== 'open') throw new HttpError(409, 'not_open', 'This request is no longer open');
  const today = await c.env.DB.prepare(
    "SELECT COUNT(*) AS n FROM referral_routes WHERE forwarded_by = ? AND reason = 'invited' AND created_at > datetime('now', '-1 day')",
  )
    .bind(user.id)
    .first<{ n: number }>();
  if ((today?.n ?? 0) >= REFERRAL_LIMITS.asksPerDay) throw new HttpError(429, 'rate_limited', 'You have reached today’s limit of asks.');
  if (!(await isCandidate(c.env, row, userId))) {
    throw new HttpError(409, 'not_candidate', 'This member cannot be asked: already reached, not in a related chapter, or not accepting requests');
  }
  await c.env.DB.prepare("INSERT INTO referral_routes (request_id, user_id, reason, forwarded_by) VALUES (?, ?, 'invited', ?)")
    .bind(row.id, userId, user.id)
    .run();
  return c.json({ referral: await getRequest(c.env, String(row.id), user) });
});

/** RF3 / RF4: a one-time link the caller sends themselves. The token is shown once. */
referrals.post('/:id/invites', async (c) => {
  const user = requireUser(c);
  const referral = await getRequest(c.env, c.req.param('id'), user);
  if (!referral) throw new HttpError(404, 'not_found', 'Referral request not found');
  if (!referral.canInvite) throw new HttpError(403, 'forbidden', 'Only people this request reached, and its chapter leads, can invite');
  const today = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM referral_invites WHERE created_by = ? AND created_at > datetime('now', '-1 day')")
    .bind(user.id)
    .first<{ n: number }>();
  if ((today?.n ?? 0) >= REFERRAL_LIMITS.invitesPerDay) throw new HttpError(429, 'rate_limited', 'You have reached today’s limit of invite links.');
  const token = newToken();
  const expires = new Date(Date.now() + REFERRAL_LIMITS.inviteDays * 86_400_000).toISOString().replace('T', ' ').slice(0, 19);
  // A routed person or the referrer forwards; a lead who was not otherwise involved invites (RF4).
  const reason = referral.myRoute && referral.myRoute.reason !== 'lead' ? 'forwarded' : referral.referrer?.userId === user.id ? 'forwarded' : 'invited';
  await c.env.DB.prepare('INSERT INTO referral_invites (id, token_hash, request_id, created_by, reason, expires_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(newId('ri'), await sha256Hex(token), referral.id, user.id, reason, expires)
    .run();
  return c.json({ token, expiresAt: expires }, 201);
});

