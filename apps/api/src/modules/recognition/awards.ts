/**
 * Recognition awards (RC1, ADR-025): the only code that writes points_ledger. Every award is
 * INSERT OR IGNORE on (rule, entity, user), so nothing is earned twice and nothing is taken back.
 * All functions do nothing when the recognition module is off.
 *
 * @feature RC1
 */
import { POINT_RULES, type FlowId, type PointRule } from '@bridge/shared';
import type { Env } from '../../env';
import { isModuleOn } from '../../lib/modules';

export interface Award {
  userId: string;
  rule: PointRule;
  entityType: 'reply' | 'post' | 'referral' | 'enrollment';
  entityId: string;
  /** NULL keeps it off chapter boards (anonymous replies, ADR-025). */
  chapterId: string | null;
}

export function awardStatement(env: Env, a: Award) {
  return env.DB.prepare(
    'INSERT OR IGNORE INTO points_ledger (user_id, chapter_id, rule, points, entity_type, entity_id) VALUES (?, ?, ?, ?, ?, ?)',
  ).bind(a.userId, a.chapterId, a.rule, POINT_RULES[a.rule].points, a.entityType, a.entityId);
}

export async function award(env: Env, a: Award): Promise<void> {
  if (!isModuleOn(env, 'recognition')) return;
  await awardStatement(env, a).run();
}

/** Called by the generic transition endpoint after every successful move. */
export async function awardForTransition(env: Env, flow: FlowId, id: string, to: string): Promise<void> {
  if (!isModuleOn(env, 'recognition')) return;
  if (flow === 'referral' && (to === 'referred' || to === 'hired')) {
    const r = await env.DB.prepare('SELECT referrer_id, requester_id, chapter_id FROM referral_requests WHERE id = ?')
      .bind(id)
      .first<{ referrer_id: string | null; requester_id: string; chapter_id: string | null }>();
    if (r?.referrer_id && r.referrer_id !== r.requester_id) {
      await award(env, { userId: r.referrer_id, rule: to === 'hired' ? 'referral_hired' : 'referral_made', entityType: 'referral', entityId: id, chapterId: r.chapter_id });
    }
    return;
  }
  if (flow === 'help' && to === 'resolved') {
    const p = await env.DB.prepare('SELECT assignee_id, author_id, chapter_id FROM posts WHERE id = ?')
      .bind(id)
      .first<{ assignee_id: string | null; author_id: string; chapter_id: string }>();
    if (p?.assignee_id && p.assignee_id !== p.author_id) {
      await award(env, { userId: p.assignee_id, rule: 'help_resolved', entityType: 'post', entityId: id, chapterId: p.chapter_id });
    }
    return;
  }
  if (flow === 'enrollment' && to === 'completed') {
    const { results } = await env.DB.prepare(
      `SELECT sp.user_id FROM enrollments e JOIN service_providers sp ON sp.service_id = e.service_id
        WHERE e.id = ? AND sp.user_id != e.seeker_id LIMIT 20`,
    )
      .bind(id)
      .all<{ user_id: string }>();
    if (results.length) {
      await env.DB.batch(results.map((r) => awardStatement(env, { userId: r.user_id, rule: 'service_delivered', entityType: 'enrollment', entityId: id, chapterId: null })));
    }
  }
}
