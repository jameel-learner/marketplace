/**
 * One endpoint for every lifecycle move: POST /api/flows/:flow/:id/transition {to, note}.
 * Who may move what is decided ONLY by packages/shared/src/flows.ts; this file
 * works out which actors the caller is for the entity, then asks the flow.
 *
 * @feature FL1 FL2 FL3 FL4 FL5 P5 A2 A6 A11 A14 A19
 */
import { Hono } from 'hono';
import { FLOWS, TransitionSchema, canTransition, type Actor, type FlowId } from '@bridge/shared';
import type { AppEnv, Env, SessionUser } from '../env';
import { HttpError, body, hasRole, requireUser } from '../lib/http';
import { getService, isServiceProvider } from '../lib/repo';
import { recordTransition, type TransitionArgs } from '../lib/transitions';

export const flows = new Hono<AppEnv>();

interface Resolved {
  status: string;
  actors: Actor[];
  table: TransitionArgs['table'];
  /** Optional guard run before the move (e.g. seat limits). */
  guard?: (to: string) => Promise<void>;
  extraSql?: (to: string) => Record<string, string> | undefined;
  extraValues?: (to: string) => Record<string, string> | undefined;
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
    return { status: o.status, actors, table: 'offers' };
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
        if (s && s.seats !== null && s.seatsTaken >= s.seats) {
          throw new HttpError(409, 'full', 'No seats left: waitlist instead');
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
    return { status: d.status, actors, table: 'deliveries' };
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
  return c.json({ id, status: to });
});
