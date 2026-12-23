/**
 * Recognition module routes, mounted at /api/recognition and guarded by MODULES (ADR-017, ADR-025).
 * My ledger is only ever mine; chapter people boards are for members and facilitators; the chapter
 * ranking is public aggregates.
 *
 * @feature RC1 RC2 RC3 S14
 */
import { Hono } from 'hono';
import { z } from 'zod';
import {
  LEADERBOARD_SIZE,
  POINT_RULES,
  POINT_RULE_IDS,
  isMonth,
  monthOf,
  type ChapterBoardRow,
  type MyRecognition,
  type PeopleBoard,
  type PointRule,
} from '@bridge/shared';
import type { AppEnv } from '../../env';
import { HttpError, body, hasRole, requireUser } from '../../lib/http';
import { isModuleOn } from '../../lib/modules';
import { notSample } from '../../lib/samples';
import { chapterRow, isChapterAdmin, memberRole } from '../chapters/repo';

export const recognition = new Hono<AppEnv>();

type Row = Record<string, unknown>;

/** [start, end) of a "YYYY-MM" month as D1 datetime strings, for index-friendly ranges. */
function monthRange(month: string): [string, string] {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
  return [`${month}-01 00:00:00`, `${next}-01 00:00:00`];
}

function monthParam(value: string | undefined): string {
  if (value === undefined || value === '') return monthOf();
  if (!isMonth(value)) throw new HttpError(422, 'invalid', 'month: use YYYY-MM');
  return value;
}

// ── My points (RC1) and pay it forward (RC3) ────────────────────────────────

recognition.get('/me', async (c) => {
  const user = requireUser(c);
  const [from, to] = monthRange(monthOf());
  const [sums, recent, outcome, chapters, workplace] = await Promise.all([
    c.env.DB.prepare(
      `SELECT rule, SUM(points) AS total,
              SUM(CASE WHEN created_at >= ? AND created_at < ? THEN points ELSE 0 END) AS month
         FROM points_ledger WHERE user_id = ? GROUP BY rule`,
    )
      .bind(from, to, user.id)
      .all<{ rule: string; total: number; month: number }>(),
    c.env.DB.prepare(
      `SELECT l.rule, l.points, l.entity_type, l.entity_id, l.created_at, c.slug, c.name,
              CASE l.entity_type
                WHEN 'reply' THEN (SELECT ch.slug || '/posts/' || x.post_id FROM post_replies x JOIN posts p ON p.id = x.post_id JOIN chapters ch ON ch.id = p.chapter_id WHERE x.id = l.entity_id)
                WHEN 'post' THEN (SELECT ch.slug || '/posts/' || p.id FROM posts p JOIN chapters ch ON ch.id = p.chapter_id WHERE p.id = l.entity_id)
              END AS post_path,
              CASE l.entity_type WHEN 'enrollment' THEN (SELECT service_id FROM enrollments WHERE id = l.entity_id) END AS service_id
         FROM points_ledger l LEFT JOIN chapters c ON c.id = l.chapter_id
        WHERE l.user_id = ? ORDER BY l.created_at DESC, l.id DESC LIMIT 30`,
    )
      .bind(user.id)
      .all<Row>(),
    c.env.DB.prepare(
      `SELECT o.id, o.detail FROM outcomes o
        WHERE o.seeker_id = ? AND o.status = 'verified'
          AND NOT EXISTS (SELECT 1 FROM recognition_prompts r WHERE r.user_id = o.seeker_id AND r.kind = 'pay_it_forward' AND r.entity_id = o.id)
        ORDER BY o.created_at DESC LIMIT 1`,
    )
      .bind(user.id)
      .first<{ id: string; detail: string | null }>(),
    c.env.DB.prepare(
      `SELECT c.slug, c.name FROM chapter_members m JOIN chapters c ON c.id = m.chapter_id
        WHERE m.user_id = ? AND m.status = 'active' AND c.status = 'active' ORDER BY c.name LIMIT 20`,
    )
      .bind(user.id)
      .all<{ slug: string; name: string }>(),
    c.env.DB.prepare('SELECT 1 AS ok FROM user_workplaces WHERE user_id = ?').bind(user.id).first(),
  ]);
  const byRule = Object.fromEntries(POINT_RULE_IDS.map((r) => [r, 0])) as Record<PointRule, number>;
  let total = 0;
  let thisMonth = 0;
  for (const s of sums.results) {
    if (s.rule in byRule) byRule[s.rule as PointRule] = s.total;
    total += s.total;
    thisMonth += s.month ?? 0;
  }
  const recognitionData: MyRecognition = {
    total,
    thisMonth,
    byRule,
    recent: recent.results.map((r) => {
      const rule = (POINT_RULE_IDS as string[]).includes(String(r.rule)) ? (r.rule as PointRule) : 'helpful_reply';
      return {
        rule,
        label: POINT_RULES[rule].label,
        points: Number(r.points),
        chapter: r.slug ? { slug: String(r.slug), name: String(r.name) } : null,
        link: r.post_path ? `/chapters/${r.post_path}` : r.entity_type === 'referral' ? '/referrals' : r.service_id ? `/services/${r.service_id}` : null,
        createdAt: String(r.created_at),
      };
    }),
    payItForward: outcome
      ? {
          outcomeId: outcome.id,
          detail: outcome.detail,
          chapters: chapters.results,
          isDonor: hasRole(user, 'provider'),
          hasWorkplace: !isModuleOn(c.env, 'referrals') || !!workplace,
        }
      : null,
  };
  return c.json({ recognition: recognitionData });
});

recognition.post('/pay-it-forward/dismiss', async (c) => {
  const user = requireUser(c);
  const { outcomeId } = await body(c, z.object({ outcomeId: z.string().min(1).max(64) }));
  const own = await c.env.DB.prepare("SELECT 1 FROM outcomes WHERE id = ? AND seeker_id = ? AND status = 'verified'").bind(outcomeId, user.id).first();
  if (!own) throw new HttpError(404, 'not_found', 'Outcome not found');
  await c.env.DB.prepare("INSERT OR IGNORE INTO recognition_prompts (user_id, kind, entity_id) VALUES (?, 'pay_it_forward', ?)")
    .bind(user.id, outcomeId)
    .run();
  return c.json({ ok: true });
});

/** RC3 / S14: become a donor (the self-serve provider role, as in onboarding). */
recognition.post('/pay-it-forward/donor', async (c) => {
  const user = requireUser(c);
  await c.env.DB.prepare("INSERT OR IGNORE INTO user_roles (user_id, role, industry_id) VALUES (?, 'provider', '*')").bind(user.id).run();
  return c.json({ ok: true });
});

// ── Boards (RC2) ────────────────────────────────────────────────────────────

/** Public: active chapters ranked by what their members achieved this month (aggregates only). */
recognition.get('/chapters', async (c) => {
  const month = monthParam(c.req.query('month'));
  const [from, to] = monthRange(month);
  const db = c.env.DB;
  const [chapters, outcomes, referralsMade, helpResolved, triage] = await Promise.all([
    db.prepare(`SELECT id, slug, name FROM chapters c WHERE status = 'active' AND ${notSample(c.env, 'c.proposed_by')} ORDER BY name LIMIT 200`).all<{ id: string; slug: string; name: string }>(),
    db.prepare(
      `SELECT m.chapter_id AS id, COUNT(DISTINCT a.entity_id) AS n
         FROM audit_log a JOIN outcomes o ON o.id = a.entity_id
         JOIN chapter_members m ON m.user_id = o.seeker_id AND m.status = 'active'
        WHERE a.flow = 'outcome' AND a.to_state = 'verified' AND a.at >= ? AND a.at < ?
        GROUP BY m.chapter_id`,
    )
      .bind(from, to)
      .all<{ id: string; n: number }>(),
    db.prepare(
      `SELECT r.chapter_id AS id, COUNT(*) AS n FROM audit_log a JOIN referral_requests r ON r.id = a.entity_id
        WHERE a.flow = 'referral' AND a.to_state = 'referred' AND a.at >= ? AND a.at < ? AND r.chapter_id IS NOT NULL
        GROUP BY r.chapter_id`,
    )
      .bind(from, to)
      .all<{ id: string; n: number }>(),
    db.prepare(
      `SELECT p.chapter_id AS id, COUNT(*) AS n FROM audit_log a JOIN posts p ON p.id = a.entity_id
        WHERE a.flow = 'help' AND a.to_state = 'resolved' AND a.at >= ? AND a.at < ?
        GROUP BY p.chapter_id`,
    )
      .bind(from, to)
      .all<{ id: string; n: number }>(),
    db.prepare(
      `SELECT p.chapter_id AS id, AVG((julianday(a.at) - julianday(p.created_at)) * 24) AS h
         FROM audit_log a JOIN posts p ON p.id = a.entity_id
        WHERE a.flow = 'help' AND a.from_state = 'open' AND a.to_state = 'triaged' AND a.at >= ? AND a.at < ?
        GROUP BY p.chapter_id`,
    )
      .bind(from, to)
      .all<{ id: string; h: number | null }>(),
  ]);
  const byId = (rows: { id: string; n: number }[]) => new Map(rows.map((r) => [r.id, r.n]));
  const o = byId(outcomes.results);
  const rf = byId(referralsMade.results);
  const hr = byId(helpResolved.results);
  const tr = new Map(triage.results.map((r) => [r.id, r.h]));
  const rows: ChapterBoardRow[] = chapters.results
    .map((ch) => ({
      slug: ch.slug,
      name: ch.name,
      verifiedOutcomes: o.get(ch.id) ?? 0,
      referralsMade: rf.get(ch.id) ?? 0,
      helpResolved: hr.get(ch.id) ?? 0,
      avgHoursToTriage: tr.has(ch.id) && tr.get(ch.id) !== null ? Math.round(Number(tr.get(ch.id)) * 10) / 10 : null,
    }))
    .sort(
      (a, b) =>
        b.verifiedOutcomes - a.verifiedOutcomes ||
        b.referralsMade - a.referralsMade ||
        b.helpResolved - a.helpResolved ||
        (a.avgHoursToTriage ?? Infinity) - (b.avgHoursToTriage ?? Infinity) ||
        a.name.localeCompare(b.name),
    )
    .slice(0, 50);
  return c.json({ month, chapters: rows });
});

/** Members-only: top helpers of one chapter for a month. */
recognition.get('/chapters/:slug', async (c) => {
  const user = requireUser(c);
  const month = monthParam(c.req.query('month'));
  const ch = await chapterRow(c.env, c.req.param('slug'));
  if (!ch || ch.status === 'proposed' || ch.status === 'declined' || ch.status === 'withdrawn') {
    throw new HttpError(404, 'not_found', 'Chapter not found');
  }
  const chapterId = String(ch.id);
  if (!(await memberRole(c.env, chapterId, user.id)) && !isChapterAdmin(user, (ch.industry_id as string | null) ?? null)) {
    throw new HttpError(403, 'members_only', 'Join this chapter to see its top helpers');
  }
  const [from, to] = monthRange(month);
  const { results } = await c.env.DB.prepare(
    `SELECT l.user_id, u.name, SUM(l.points) AS points
       FROM points_ledger l JOIN users u ON u.id = l.user_id
      WHERE l.chapter_id = ? AND l.created_at >= ? AND l.created_at < ?
      GROUP BY l.user_id ORDER BY points DESC, u.name LIMIT ${LEADERBOARD_SIZE}`,
  )
    .bind(chapterId, from, to)
    .all<{ user_id: string; name: string | null; points: number }>();
  const board: PeopleBoard = {
    chapter: { slug: String(ch.slug), name: String(ch.name) },
    month,
    people: results.map((r, i) => ({ rank: i + 1, userId: r.user_id, name: r.name ?? 'Bridge member', points: r.points, isMe: r.user_id === user.id })),
  };
  return c.json({ board });
});
