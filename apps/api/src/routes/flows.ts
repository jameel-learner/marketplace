/**
 * One endpoint for every lifecycle move: POST /api/flows/:flow/:id/transition {to, note}.
 * Who may move what is decided ONLY by packages/shared/src/flows.ts; this file
 * works out which actors the caller is for the entity, then asks the flow.
 *
 * @feature FL1 FL2 FL3 FL4 FL5 FL6 FL7 FL8 P5 A2 A6 A11 A14 A19 CH4 CH8 RF5 RC1
 */
import { Hono } from 'hono';
import { ENROLLMENT_FLOW, FLOWS, SERVICE_FLOW, TransitionSchema, canTransition, type Actor, type FlowId } from '@bridge/shared';
import type { AppEnv, Env, SessionUser } from '../env';
import { HttpError, body, hasRole, requireUser } from '../lib/http';
import { getService, isServiceProvider } from '../lib/repo';
import { recordTransition, type TransitionArgs } from '../lib/transitions';
import { isModuleOn } from '../lib/modules';
import { chapterRow, isChapterAdmin, joinStatement, memberRole } from '../modules/chapters/repo';
import { forumAccess, helpActors } from '../modules/chapters/forum-repo';
import { recordHire, referralActors, requestRow } from '../modules/referrals/repo';
import { awardForTransition } from '../modules/recognition/awards';

export const flows = new Hono<AppEnv>();

interface Resolved {
  status: string;
  actors: Actor[];
  table: TransitionArgs['table'];
  /** Optional guard run before the move (e.g. seat limits). */
  guard?: (to: string) => Promise<void>;
  extraSql?: (to: string) => Record<string, string> | undefined;
  extraValues?: (to: string) => Record<string, string | null> | undefined;
  /** Side effects after a successful move (e.g. FL6 approval makes the proposer the lead). */
  after?: (to: string) => Promise<void>;
}

/**
 * ADR-037: a one-time service follows its only batch or project: starting it closes applications, completing it
 * completes the service (each move through recordTransition, so it is audited).
 */
async function moveOneTimeService(env: Env, deliveryId: string, to: string, actorId: string) {
  if (to !== 'in_progress' && to !== 'completed') return;
  const d = await env.DB.prepare('SELECT service_id FROM deliveries WHERE id = ?').bind(deliveryId).first<{ service_id: string }>();
  const s = d ? await getService(env, d.service_id) : null;
  if (!s || s.runs !== 'one_time') return;
  const move = (from: string, next: string) =>
    recordTransition(env, { flow: SERVICE_FLOW, table: 'services', id: s.id, from, to: next, actorId, note: `One-time service: its ${to === 'in_progress' ? 'run started' : 'run completed'}` });
  if (s.status === 'published') await move('published', 'enrollment_closed');
  if (to === 'completed' && (s.status === 'published' || s.status === 'enrollment_closed')) await move('enrollment_closed', 'completed');
}

/**
 * ADR-036: the batch carries its learners. Starting it starts its accepted members, completing it completes those in
 * progress (each through recordTransition, with points where they apply); cancelling it returns members who had not
 * started to the queue for the next batch.
 */
async function moveBatchMembers(env: Env, deliveryId: string, to: string, actorId: string) {
  await moveOneTimeService(env, deliveryId, to, actorId);
  const step = to === 'in_progress' ? { from: 'accepted', to: 'in_progress' } : to === 'completed' ? { from: 'in_progress', to: 'completed' } : null;
  if (to === 'cancelled') {
    await env.DB.prepare("UPDATE enrollments SET delivery_id = NULL, updated_at = datetime('now') WHERE delivery_id = ? AND status = 'accepted'").bind(deliveryId).run();
    return;
  }
  if (!step) return;
  const { results } = await env.DB.prepare('SELECT id FROM enrollments WHERE delivery_id = ? AND status = ?').bind(deliveryId, step.from).all<{ id: string }>();
  for (const e of results) {
    await recordTransition(env, { flow: ENROLLMENT_FLOW, table: 'enrollments', id: e.id, from: step.from, to: step.to, actorId, note: `Batch ${to === 'in_progress' ? 'started' : 'completed'}` });
    await awardForTransition(env, 'enrollment', e.id, step.to);
  }
}

async function resolve(env: Env, flow: FlowId, id: string, user: SessionUser): Promise<Resolved | null> {
  const actors: Actor[] = [];
  if (flow === 'offer') {
    const o = await env.DB.prepare('SELECT status, provider_id, industry_id FROM offers WHERE id = ?')
      .bind(id)
      .first<{ status: string; provider_id: string; industry_id: string }>();
    if (!o) return null;
    if (o.provider_id === user.id) actors.push('provider');
    if (hasRole(user, 'admin', o.industry_id)) actors.push('admin');
    return {
      status: o.status,
      actors,
      table: 'offers',
      // A3: "converted" means a service exists. Only the service builder (POST /admin/services) converts, because it
      // creates the service and converts the offer together; a bare status change would leave nothing to publish.
      guard: async (to) => {
        if (to === 'converted') throw new HttpError(409, 'use_builder', 'Use "Build service": it creates the service and converts the offer in one step.');
      },
    };
  }
  if (flow === 'service') {
    const s = await getService(env, id);
    if (!s) return null;
    if (await isServiceProvider(env, id, user.id)) actors.push('provider');
    if (hasRole(user, 'admin', s.industryId)) actors.push('admin');
    return {
      status: s.status,
      actors,
      table: 'services',
      extraSql: (to) => (to === 'published' ? { published_at: "datetime('now')" } : undefined),
    };
  }
  if (flow === 'enrollment') {
    const e = await env.DB.prepare(
      'SELECT e.status, e.seeker_id, e.service_id, s.industry_id FROM enrollments e JOIN services s ON s.id = e.service_id WHERE e.id = ?',
    )
      .bind(id)
      .first<{ status: string; seeker_id: string; service_id: string; industry_id: string }>();
    if (!e) return null;
    if (e.seeker_id === user.id) actors.push('seeker');
    if (await isServiceProvider(env, e.service_id, user.id)) actors.push('provider');
    if (hasRole(user, 'admin', e.industry_id)) actors.push('admin');
    return {
      status: e.status,
      actors,
      table: 'enrollments',
      guard: async (to) => {
        if (to !== 'accepted') return;
        const s = await getService(env, e.service_id);
        // ADR-036/037: only a one-time service's places run out; a recurring one keeps accepting for its next batch.
        if (s && s.runs === 'one_time' && s.seats !== null && s.seatsTaken >= s.seats) {
          throw new HttpError(409, 'full', 'No places left: waitlist instead');
        }
      },
    };
  }
  if (flow === 'delivery') {
    const d = await env.DB.prepare('SELECT status, service_id, industry_id FROM deliveries WHERE id = ?')
      .bind(id)
      .first<{ status: string; service_id: string; industry_id: string }>();
    if (!d) return null;
    if (await isServiceProvider(env, d.service_id, user.id)) actors.push('provider');
    if (hasRole(user, 'admin', d.industry_id)) actors.push('admin');
    return { status: d.status, actors, table: 'deliveries', after: (to) => moveBatchMembers(env, id, to, user.id) };
  }
  if (flow === 'chapter') {
    // FL6 (v3, ADR-019): author = proposer; lead = lead or co-lead; admin = facilitator of its industry.
    if (!isModuleOn(env, 'chapters')) return null;
    const ch = await env.DB.prepare('SELECT status, industry_id, proposed_by FROM chapters WHERE id = ?')
      .bind(id)
      .first<{ status: string; industry_id: string | null; proposed_by: string | null }>();
    if (!ch) return null;
    if (ch.proposed_by === user.id) actors.push('author');
    const role = await memberRole(env, id, user.id);
    if (role === 'lead' || role === 'co_lead') actors.push('lead');
    if (isChapterAdmin(user, ch.industry_id)) actors.push('admin');
    return {
      status: ch.status,
      actors,
      table: 'chapters',
      extraValues: (to) => (to === 'active' && ch.status === 'proposed' ? { approved_by: user.id } : undefined),
      after: async (to) => {
        if (to === 'active' && ch.status === 'proposed' && ch.proposed_by) {
          await joinStatement(env, id, ch.proposed_by, 'lead').run();
        }
      },
    };
  }
  if (flow === 'help') {
    // FL8 (v3, ADR-023): actors from the post's chapter; triage carries data, so it has its own endpoint.
    if (!isModuleOn(env, 'chapters')) return null;
    const p = await env.DB.prepare("SELECT status, author_id, chapter_id FROM posts WHERE id = ? AND kind = 'help' AND status IS NOT NULL")
      .bind(id)
      .first<{ status: string; author_id: string; chapter_id: string }>();
    if (!p) return null;
    const chapter = await chapterRow(env, p.chapter_id);
    if (!chapter) return null;
    const access = await forumAccess(env, chapter, user);
    if (!access.canRead) return { status: p.status, actors: [], table: 'posts' };
    return {
      status: p.status,
      actors: helpActors(p.author_id, access),
      table: 'posts',
      guard: async (to) => {
        if (to === 'triaged') throw new HttpError(422, 'use_triage', 'Triage with POST /api/posts/:id/triage (problem type and assignee)');
      },
    };
  }
  if (flow === 'referral') {
    // FL7 (v3, ADR-024): author = requester; lead = chapter lead or co-lead; referrer = routed (open) or claimer.
    if (!isModuleOn(env, 'referrals')) return null;
    const row = await requestRow(env, id);
    if (!row) return null;
    const from = String(row.status);
    return {
      status: from,
      actors: await referralActors(env, row, user),
      table: 'referral_requests',
      extraValues: (to) => (to === 'claimed' ? { referrer_id: user.id } : from === 'claimed' && to === 'open' ? { referrer_id: null } : undefined),
      after: async (to) => {
        if (to === 'hired') await recordHire(env, row, user.id);
      },
    };
  }
  // outcome: admins of the seeker's industry verify
  const o = await env.DB.prepare(
    'SELECT o.status, p.industry_id FROM outcomes o LEFT JOIN profiles p ON p.user_id = o.seeker_id WHERE o.id = ?',
  )
    .bind(id)
    .first<{ status: string; industry_id: string | null }>();
  if (!o) return null;
  if (hasRole(user, 'admin', o.industry_id ?? undefined)) actors.push('admin');
  return {
    status: o.status,
    actors,
    table: 'outcomes',
    extraValues: () => ({ verified_by: user.id }),
  };
}

flows.post('/:flow/:id/transition', async (c) => {
  const user = requireUser(c);
  const flowId = c.req.param('flow') as FlowId;
  const flow = FLOWS[flowId];
  if (!flow) throw new HttpError(404, 'not_found', 'Unknown flow');
  const { to, note } = await body(c, TransitionSchema);
  const id = c.req.param('id');

  const r = await resolve(c.env, flowId, id, user);
  if (!r) throw new HttpError(404, 'not_found', `${flow.id} not found`);
  if (r.actors.length === 0) throw new HttpError(403, 'forbidden', 'You are not part of this item');
  if (!r.actors.some((a) => canTransition(flow, r.status, to, a))) {
    throw new HttpError(403, 'forbidden', `You cannot move this ${flow.id} from ${r.status} to ${to}`);
  }
  await r.guard?.(to);
  await recordTransition(c.env, {
    flow,
    table: r.table,
    id,
    from: r.status,
    to,
    actorId: user.id,
    note,
    extraSql: r.extraSql?.(to),
    extraValues: r.extraValues?.(to),
  });
  await r.after?.(to);
  // RC1 (ADR-025): points for the moves that earn them; a no-op when recognition is off.
  await awardForTransition(c.env, flowId, id, to);
  return c.json({ id, status: to });
});
