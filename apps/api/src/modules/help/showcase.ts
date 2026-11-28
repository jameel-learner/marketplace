/**
 * Sample-data showcase for Help (HL4, ADR-031): live, read-only examples built ONLY from rows owned by sample
 * accounts (addresses in SEED_EMAIL_DOMAINS), never a real user's data. Anonymous posts stay anonymous.
 *
 * @feature HL4
 */
import { DEFAULT_PLAYBOOK, POST_KIND_LABELS, PROBLEM_TYPE_LABELS, SERVICE_TYPE_LABELS, type ShowcaseItem, type ShowcaseKind } from '@bridge/shared';
import type { Env } from '../../env';
import { seedDomains } from '../../lib/email';

type Row = Record<string, unknown>;
const s = (v: unknown) => (v === null || v === undefined ? null : String(v));

/** SQL condition: the user column belongs to a sample account. Binds ?1 = JSON array of sample domains. */
const isSample = (col: string) => `EXISTS (SELECT 1 FROM users su, json_each(?1) d WHERE su.id = ${col} AND lower(su.email) LIKE '%@' || d.value)`;

export async function showcase(env: Env, kind: ShowcaseKind): Promise<ShowcaseItem[]> {
  const domains = JSON.stringify(seedDomains(env));
  if (seedDomains(env).length === 0) return [];
  const all = async (sql: string) => (await env.DB.prepare(sql).bind(domains).all<Row>()).results;

  switch (kind) {
    case 'chapters': {
      const rows = await all(
        `SELECT c.slug, c.name, c.description,
                (SELECT COUNT(*) FROM chapter_members m WHERE m.chapter_id = c.id AND m.status = 'active') AS members,
                (SELECT group_concat(u.name, ', ') FROM chapter_members m JOIN users u ON u.id = m.user_id
                  WHERE m.chapter_id = c.id AND m.status = 'active' AND m.role IN ('lead', 'co_lead')) AS leads
           FROM chapters c
          WHERE c.status = 'active'
            AND EXISTS (SELECT 1 FROM chapter_members m WHERE m.chapter_id = c.id AND m.role = 'lead' AND m.status = 'active')
            AND NOT EXISTS (SELECT 1 FROM chapter_members m WHERE m.chapter_id = c.id AND m.role IN ('lead', 'co_lead') AND m.status = 'active' AND NOT ${isSample('m.user_id')})
          ORDER BY members DESC LIMIT 6`,
      );
      return rows.map((r) => ({ title: String(r.name), subtitle: `${r.members} members · led by ${s(r.leads) ?? 'nobody yet'}`, text: s(r.description), link: `/chapters/${r.slug}` }));
    }
    case 'posts': {
      const rows = await all(
        `SELECT p.id, p.kind, p.title, substr(p.body, 1, 160) AS excerpt, p.anonymous, p.reply_count, u.name, c.slug, c.name AS chapter
           FROM posts p JOIN users u ON u.id = p.author_id JOIN chapters c ON c.id = p.chapter_id
          WHERE p.hidden_at IS NULL AND c.status = 'active' AND ${isSample('p.author_id')}
          ORDER BY p.last_activity_at DESC LIMIT 8`,
      );
      return rows.map((r) => ({
        title: String(r.title),
        subtitle: `${POST_KIND_LABELS[r.kind as keyof typeof POST_KIND_LABELS] ?? r.kind} in ${r.chapter} · by ${Number(r.anonymous) === 1 ? 'an anonymous member' : r.name} · ${r.reply_count} replies`,
        text: s(r.excerpt),
        link: `/chapters/${r.slug}/posts/${r.id}`,
      }));
    }
    case 'help': {
      const rows = await all(
        `SELECT p.id, p.title, p.status, p.problem_type, c.slug, c.name AS chapter,
                (SELECT name FROM users WHERE id = p.assignee_id) AS assignee
           FROM posts p JOIN chapters c ON c.id = p.chapter_id
          WHERE p.kind = 'help' AND p.status IS NOT NULL AND p.hidden_at IS NULL AND ${isSample('p.author_id')}
          ORDER BY p.created_at DESC LIMIT 6`,
      );
      const label: Record<string, string> = { open: 'Waiting for triage', triaged: 'Being helped', resolved: 'Resolved', closed: 'Closed' };
      return rows.map((r) => ({
        title: String(r.title),
        subtitle: `${label[String(r.status)] ?? r.status} · ${r.chapter}${r.problem_type ? ` · ${PROBLEM_TYPE_LABELS[r.problem_type as keyof typeof PROBLEM_TYPE_LABELS] ?? r.problem_type}` : ''}${r.assignee ? ` · taken on by ${r.assignee}` : ''}`,
        text: null,
        link: `/chapters/${r.slug}/posts/${r.id}`,
      }));
    }
    case 'services': {
      const rows = await all(
        `SELECT sv.id, sv.title, sv.summary, sv.service_type, sv.cost_model, sv.budget
           FROM services sv
          WHERE sv.status = 'published'
            AND EXISTS (SELECT 1 FROM service_providers sp WHERE sp.service_id = sv.id)
            AND NOT EXISTS (SELECT 1 FROM service_providers sp WHERE sp.service_id = sv.id AND NOT ${isSample('sp.user_id')})
          ORDER BY sv.published_at DESC LIMIT 6`,
      );
      return rows.map((r) => ({
        title: String(r.title),
        subtitle: `${SERVICE_TYPE_LABELS[r.service_type as keyof typeof SERVICE_TYPE_LABELS] ?? r.service_type} · ${r.cost_model === 'free' ? 'Free' : (s(r.budget) ?? String(r.cost_model))}`,
        text: s(r.summary),
        link: `/services/${r.id}`,
      }));
    }
    case 'referrals': {
      // No names: who asked and who refers stay private, even in the sample data (ADR-024).
      const rows = await all(
        `SELECT r.role_title, r.status, co.name AS company, c.name AS chapter
           FROM referral_requests r JOIN companies co ON co.id = r.company_id LEFT JOIN chapters c ON c.id = r.chapter_id
          WHERE ${isSample('r.requester_id')} ORDER BY r.updated_at DESC LIMIT 6`,
      );
      const label: Record<string, string> = { open: 'Open: waiting for someone to take it on', claimed: 'Someone took it on', referred: 'Referred', interviewing: 'Interviewing', hired: 'Hired', not_selected: 'Not selected', closed: 'Closed' };
      return rows.map((r) => ({ title: `${r.role_title} at ${r.company}`, subtitle: `${label[String(r.status)] ?? r.status}${r.chapter ? ` · ${r.chapter}` : ''}`, text: null, link: '/referrals' }));
    }
    case 'playbook': {
      const r = (
        await all(
          `SELECT c.slug, c.name, p.steps FROM chapter_playbooks p JOIN chapters c ON c.id = p.chapter_id
            WHERE c.status = 'active' AND ${isSample('p.updated_by')} LIMIT 1`,
        )
      )[0];
      const steps = r ? (JSON.parse(String(r.steps)) as { title: string; body: string }[]) : [...DEFAULT_PLAYBOOK];
      return steps.map((st, i) => ({
        title: `${i + 1}. ${st.title}`,
        subtitle: r ? `${r.name} chapter playbook` : 'Bridge default playbook',
        text: st.body,
        link: r ? `/chapters/${r.slug}/playbook` : null,
      }));
    }
    case 'recognition': {
      const rows = await all(
        `SELECT u.name, c.name AS chapter, SUM(l.points) AS points
           FROM points_ledger l JOIN users u ON u.id = l.user_id JOIN chapters c ON c.id = l.chapter_id
          WHERE ${isSample('l.user_id')} GROUP BY l.user_id, l.chapter_id ORDER BY points DESC LIMIT 6`,
      );
      return rows.map((r) => ({ title: String(r.name), subtitle: `${r.points} points in ${r.chapter}`, text: null, link: '/recognition' }));
    }
  }
}

/** A short text version for the model's context (titles and subtitles only). */
export function showcaseText(kind: ShowcaseKind, items: ShowcaseItem[]): string {
  return `Examples (${kind}): ${items.slice(0, 5).map((i) => `${i.title} (${i.subtitle ?? ''})`).join('; ')}`;
}
