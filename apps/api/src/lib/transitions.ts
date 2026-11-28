/**
 * Applies a flow transition with an optimistic status check and an audit row.
 * Routes MUST call this (never UPDATE status directly) so flows.ts stays the
 * single authority on which moves exist.
 *
 * @feature FL1 FL2 FL3 FL4 FL5 FL6 FL7 FL8
 */
import type { Flow } from '@bridge/shared';
import type { Env } from '../env';
import { HttpError } from './http';

const TABLES = {
  offers: { updatedAt: true },
  services: { updatedAt: true },
  enrollments: { updatedAt: true },
  outcomes: { updatedAt: false },
  deliveries: { updatedAt: true },
  chapters: { updatedAt: true },
  posts: { updatedAt: false },
  referral_requests: { updatedAt: true },
} as const;

export interface TransitionArgs {
  flow: Flow<string>;
  table: keyof typeof TABLES;
  id: string;
  from: string;
  to: string;
  actorId: string;
  note?: string | null;
  /** Extra column assignments, e.g. { published_at: "datetime('now')" } (SQL expressions, never user input). */
  extraSql?: Record<string, string>;
  /** Extra columns set to bound values (safe for any value). */
  extraValues?: Record<string, string | number | null>;
}

export async function recordTransition(env: Env, a: TransitionArgs): Promise<void> {
  if (!a.flow.transitions.some((t) => t.from === a.from && t.to === a.to)) {
    throw new HttpError(409, 'bad_transition', `${a.flow.id}: ${a.from} -> ${a.to} is not a valid move`);
  }
  const sets = ['status = ?'];
  if (TABLES[a.table].updatedAt) sets.push("updated_at = datetime('now')");
  for (const [col, expr] of Object.entries(a.extraSql ?? {})) sets.push(`${col} = ${expr}`);
  const extra = Object.entries(a.extraValues ?? {});
  for (const [col] of extra) sets.push(`${col} = ?`);

  const res = await env.DB.prepare(`UPDATE ${a.table} SET ${sets.join(', ')} WHERE id = ? AND status = ?`)
    .bind(a.to, ...extra.map(([, v]) => v), a.id, a.from)
    .run();
  if (res.meta.changes !== 1) {
    throw new HttpError(409, 'stale_state', 'This item changed in the meantime. Refresh and try again.');
  }
  await env.DB.prepare(
    'INSERT INTO audit_log (actor_id, flow, entity_id, from_state, to_state, note) VALUES (?, ?, ?, ?, ?, ?)',
  )
    .bind(a.actorId, a.flow.id, a.id, a.from, a.to, a.note ?? null)
    .run();
}
