/**
 * Suggested referrers (RF6, ADR-028): members a request's chapter leads might ask, ranked from chapter,
 * domain, skills, past referrals, donor role and recent forum activity, with plain reasons. Workplaces are
 * read only to respect an opt-out; the requester never sees suggestions.
 *
 * @feature RF6
 */
import { REFERRAL_LIMITS, type SuggestedReferrer } from '@bridge/shared';
import type { Env, SessionUser } from '../../env';
import { isChapterAdmin, memberRole } from '../chapters/repo';
import { notSample } from '../../lib/samples';

type Row = Record<string, unknown>;

/** Scores are constants here so the group can tune them in one place. */
const WEIGHT = { inChapter: 3, related: 2, skillEach: 1, skillMax: 3, hasReferred: 3, donor: 1, active: 1 } as const;

/** The request's chapter leads (lead, co-lead) and facilitators of that chapter. */
export async function canSuggest(env: Env, row: Row, user: SessionUser): Promise<boolean> {
  if (!row.chapter_id) return false;
  if (isChapterAdmin(user, (row.chapter_industry as string | null) ?? null)) return true;
  const role = await memberRole(env, String(row.chapter_id), user.id);
  return role === 'lead' || role === 'co_lead';
}

/** Chapters whose members are candidates: the request's chapter and active chapters sharing one of its domains. */
async function relatedChapters(env: Env, chapterId: string): Promise<Map<string, string>> {
  const { results } = await env.DB.prepare(
    `SELECT c.id, c.name FROM chapters c WHERE c.id = ?1
     UNION
     SELECT DISTINCT c.id, c.name FROM chapter_domains d1
       JOIN chapter_domains d2 ON d2.domain_id = d1.domain_id
       JOIN chapters c ON c.id = d2.chapter_id AND c.status = 'active'
      WHERE d1.chapter_id = ?1`,
  )
    .bind(chapterId)
    .all<{ id: string; name: string }>();
  return new Map(results.map((r) => [r.id, r.name]));
}

/** Active members of those chapters who may be suggested (or asked) for this request. */
async function candidateMemberships(env: Env, row: Row, chapters: Map<string, string>) {
  const { results } = await env.DB.prepare(
    `SELECT m.user_id, m.chapter_id, u.name, pf.headline
       FROM chapter_members m JOIN users u ON u.id = m.user_id LEFT JOIN profiles pf ON pf.user_id = m.user_id
      WHERE m.status = 'active' AND m.chapter_id IN (SELECT value FROM json_each(?1))
        AND m.user_id != ?2
        AND m.user_id NOT IN (SELECT user_id FROM referral_routes WHERE request_id = ?3)
        AND m.user_id NOT IN (SELECT user_id FROM user_workplaces WHERE company_id = ?4 AND accepts_requests = 0)
        AND ${notSample(env, 'm.user_id')}
      LIMIT 400`,
  )
    .bind(JSON.stringify([...chapters.keys()]), row.requester_id, row.id, row.company_id)
    .all<Row>();
  return results;
}

export async function isCandidate(env: Env, row: Row, userId: string): Promise<boolean> {
  if (!row.chapter_id) return false;
  const chapters = await relatedChapters(env, String(row.chapter_id));
  return (await candidateMemberships(env, row, chapters)).some((m) => m.user_id === userId);
}

export async function suggestReferrers(env: Env, row: Row): Promise<SuggestedReferrer[]> {
  if (!row.chapter_id) return [];
  const chapterId = String(row.chapter_id);
  const chapters = await relatedChapters(env, chapterId);
  const memberships = await candidateMemberships(env, row, chapters);
  const people = new Map<string, { name: string; headline: string | null; chapters: string[] }>();
  for (const m of memberships) {
    const p = people.get(String(m.user_id)) ?? { name: String(m.name ?? 'Bridge member'), headline: m.headline ? String(m.headline) : null, chapters: [] };
    p.chapters.push(String(m.chapter_id));
    people.set(String(m.user_id), p);
  }
  const ids = [...people.keys()].slice(0, 200);
  if (ids.length === 0) return [];
  const { results: facts } = await env.DB.prepare(
    `SELECT v.value AS user_id,
            (SELECT COUNT(*) FROM user_skills a JOIN user_skills b ON b.skill_id = a.skill_id
              WHERE a.user_id = v.value AND b.user_id = ?2) AS shared_skills,
            EXISTS (SELECT 1 FROM referral_requests r WHERE r.referrer_id = v.value
                      AND r.status IN ('referred', 'interviewing', 'hired', 'not_selected')) AS has_referred,
            EXISTS (SELECT 1 FROM user_roles ur WHERE ur.user_id = v.value AND ur.role = 'provider') AS donor,
            EXISTS (SELECT 1 FROM post_replies x JOIN posts p ON p.id = x.post_id
                     WHERE x.author_id = v.value AND p.chapter_id = ?3 AND x.created_at > datetime('now', '-30 days')) AS active
       FROM json_each(?1) v`,
  )
    .bind(JSON.stringify(ids), row.requester_id, chapterId)
    .all<Row>();

  const ranked: SuggestedReferrer[] = facts.map((f) => {
    const id = String(f.user_id);
    const p = people.get(id)!;
    const reasons: string[] = [];
    let score = 0;
    if (p.chapters.includes(chapterId)) {
      score += WEIGHT.inChapter;
      reasons.push(`Member of ${chapters.get(chapterId)}`);
    } else {
      score += WEIGHT.related;
      reasons.push(`Member of ${chapters.get(p.chapters[0]!) ?? 'a related chapter'} (same domain)`);
    }
    const shared = Math.min(Number(f.shared_skills ?? 0), WEIGHT.skillMax);
    if (shared > 0) {
      score += shared * WEIGHT.skillEach;
      reasons.push(`Shares ${Number(f.shared_skills)} ${Number(f.shared_skills) === 1 ? 'skill' : 'skills'} with the requester`);
    }
    if (Number(f.has_referred) === 1) {
      score += WEIGHT.hasReferred;
      reasons.push('Has made referrals on Bridge');
    }
    if (Number(f.donor) === 1) {
      score += WEIGHT.donor;
      reasons.push('Opportunity provider on Bridge');
    }
    if (Number(f.active) === 1) {
      score += WEIGHT.active;
      reasons.push('Active in the forum this month');
    }
    return { userId: id, name: p.name, headline: p.headline, score, reasons };
  });
  return ranked.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name)).slice(0, REFERRAL_LIMITS.suggestions);
}
