/**
 * Weekly lead digest (CH11, ADR-029): what needs each chapter lead this week, emailed on Monday mornings by a
 * Cron Trigger, batched for the free tier and logged per lead and week so it is sent once. Also the routes
 * for the lead's settings, preview and test email.
 *
 * @feature CH11
 */
import type { Hono } from 'hono';
import { DIGEST_LIMITS, DigestPrefSchema, digestWeek, type DigestChapter, type DigestPreview, type DigestSettings } from '@bridge/shared';
import type { AppEnv, Env } from '../../env';
import { seedDomains, sendEmail } from '../../lib/email';
import { HttpError, body, requireUser } from '../../lib/http';
import { isModuleOn } from '../../lib/modules';

type Row = Record<string, unknown>;

/** D1 datetime text for a Date. */
const sqlTime = (d: Date) => d.toISOString().replace('T', ' ').slice(0, 19);

/** Everything a lead's digest says, for every active chapter they lead or co-lead. */
export async function collectDigest(env: Env, userId: string, now: Date = new Date()): Promise<DigestChapter[]> {
  const t = sqlTime(now);
  const referralsOn = isModuleOn(env, 'referrals') ? 1 : 0;
  const { results: rows } = await env.DB.prepare(
    `SELECT c.id, c.slug, c.name,
       (SELECT COUNT(*) FROM chapter_members m WHERE m.chapter_id = c.id AND m.status = 'active' AND m.joined_at > datetime(?2, '-7 days')) AS new_members,
       (SELECT COUNT(*) FROM posts p WHERE p.chapter_id = c.id AND p.kind = 'help' AND p.status = 'open' AND p.hidden_at IS NULL) AS help_waiting,
       (SELECT COUNT(*) FROM audit_log a JOIN posts p ON p.id = a.entity_id
         WHERE a.flow = 'help' AND a.to_state = 'resolved' AND p.chapter_id = c.id AND a.at > datetime(?2, '-7 days')) AS help_resolved,
       (SELECT COUNT(*) FROM posts p WHERE p.chapter_id = c.id AND p.reply_count = 0 AND p.hidden_at IS NULL AND p.created_at < datetime(?2, '-1 day')) AS unanswered,
       (SELECT COUNT(*) FROM content_reports r WHERE r.chapter_id = c.id AND r.resolution IS NULL) AS reports,
       CASE WHEN ?3 = 1 THEN (SELECT COUNT(*) FROM referral_requests r WHERE r.chapter_id = c.id AND r.status = 'open'
         AND NOT EXISTS (SELECT 1 FROM referral_routes x WHERE x.request_id = r.id AND x.reason != 'lead' AND x.response IS NULL)) END AS connector
       FROM chapters c
       JOIN chapter_members me ON me.chapter_id = c.id AND me.user_id = ?1 AND me.status = 'active' AND me.role IN ('lead', 'co_lead')
      WHERE c.status = 'active' ORDER BY c.name LIMIT 20`,
  )
    .bind(userId, t, referralsOn)
    .all<Row>();
  if (rows.length === 0) return [];
  const ids = JSON.stringify(rows.map((r) => String(r.id)));
  const { results: titles } = await env.DB.prepare(
    `SELECT * FROM (
       SELECT 'assigned' AS k, p.chapter_id, p.id, p.title, p.triaged_at AS t FROM posts p
        WHERE p.assignee_id = ?1 AND p.kind = 'help' AND p.status = 'triaged' AND p.hidden_at IS NULL
          AND p.chapter_id IN (SELECT value FROM json_each(?2))
       UNION ALL
       SELECT 'unanswered', p.chapter_id, p.id, p.title, p.created_at FROM posts p
        WHERE p.reply_count = 0 AND p.hidden_at IS NULL AND p.created_at < datetime(?3, '-1 day')
          AND p.chapter_id IN (SELECT value FROM json_each(?2))
     ) ORDER BY t LIMIT 200`,
  )
    .bind(userId, ids, t)
    .all<Row>();
  return rows.map((r) => {
    const mine = (k: string) =>
      titles
        .filter((x) => x.k === k && x.chapter_id === r.id)
        .slice(0, DIGEST_LIMITS.titles)
        .map((x) => ({ id: String(x.id), title: String(x.title) }));
    return {
      slug: String(r.slug),
      name: String(r.name),
      newMembers: Number(r.new_members ?? 0),
      helpWaiting: Number(r.help_waiting ?? 0),
      helpAssignedToMe: mine('assigned'),
      helpResolved: Number(r.help_resolved ?? 0),
      unanswered: Number(r.unanswered ?? 0),
      unansweredOldest: mine('unanswered'),
      openReports: Number(r.reports ?? 0),
      needsConnector: r.connector === null || r.connector === undefined ? null : Number(r.connector),
    };
  });
}

const isQuiet = (c: DigestChapter) =>
  c.newMembers === 0 && c.helpWaiting === 0 && c.helpAssignedToMe.length === 0 && c.helpResolved === 0 &&
  c.unanswered === 0 && c.openReports === 0 && !c.needsConnector;

/** Plain-text email (the mail drivers send text only). */
export function renderDigest(env: Env, name: string | null, chapters: DigestChapter[], now: Date = new Date()): DigestPreview {
  const week = digestWeek(now);
  const base = (env.APP_URL ?? '').replace(/\/+$/, '');
  const active = chapters.filter((c) => !isQuiet(c));
  const isEmpty = active.length === 0;
  const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  const lines: string[] = [`Hi ${name?.split(' ')[0] ?? 'there'},`, ''];
  if (isEmpty) {
    lines.push('Nothing new needs you in your chapters this week. Thank you for leading.');
  } else {
    lines.push(`Here is what needs you this week (week of ${week}).`);
    for (const c of active) {
      lines.push('', `== ${c.name} ==  ${base}/chapters/${c.slug}`);
      if (c.newMembers) lines.push(`- ${plural(c.newMembers, 'new member')} joined. Say hello in the forum.`);
      if (c.helpWaiting) lines.push(`- ${plural(c.helpWaiting, 'help request')} waiting for triage.`);
      if (c.helpAssignedToMe.length) {
        lines.push('- Assigned to you:');
        for (const p of c.helpAssignedToMe) lines.push(`    ${p.title}  ${base}/chapters/${c.slug}/posts/${p.id}`);
      }
      if (c.unanswered) {
        lines.push(`- ${plural(c.unanswered, 'post')} without a reply after a day. Oldest:`);
        for (const p of c.unansweredOldest) lines.push(`    ${p.title}  ${base}/chapters/${c.slug}/posts/${p.id}`);
      }
      if (c.openReports) lines.push(`- ${plural(c.openReports, 'open report')} to review.`);
      if (c.needsConnector) lines.push(`- ${plural(c.needsConnector, 'referral request')} needing a connector: ${base}/referrals`);
      if (c.helpResolved) lines.push(`- ${plural(c.helpResolved, 'help request')} resolved this week. Well done.`);
    }
  }
  lines.push('', '--', 'Bridge weekly digest for chapter leads. Switch it off on any chapter page you lead.');
  return {
    week,
    chapters,
    isEmpty,
    subject: isEmpty ? 'Bridge: a quiet week in your chapters' : `Bridge: your week in ${active.length === 1 ? active[0]!.name : `${active.length} chapters`}`,
    text: lines.join('\n'),
  };
}

/** The Cron Trigger: send this week's digests that are not sent yet, at most DIGEST_LIMITS.perRun per run. */
export async function runWeeklyDigest(env: Env, now: Date = new Date()) {
  const summary = { week: digestWeek(now), considered: 0, sent: 0, empty: 0, failed: 0 };
  if (!isModuleOn(env, 'chapters')) return summary;
  const skipDomains = env.DIGEST_SAMPLES === 'on' ? [] : seedDomains(env);
  const { results: people } = await env.DB.prepare(
    `SELECT DISTINCT u.id, u.email, u.name FROM chapter_members m
       JOIN users u ON u.id = m.user_id
       JOIN chapters c ON c.id = m.chapter_id AND c.status = 'active'
      WHERE m.status = 'active' AND m.role IN ('lead', 'co_lead') AND u.status = 'active'
        AND NOT EXISTS (SELECT 1 FROM digest_log l WHERE l.user_id = u.id AND l.week = ?1)
        AND COALESCE((SELECT weekly FROM digest_prefs p WHERE p.user_id = u.id), 1) = 1
        AND NOT EXISTS (SELECT 1 FROM json_each(?2) d WHERE lower(u.email) LIKE '%@' || d.value)
      ORDER BY u.id LIMIT ${DIGEST_LIMITS.perRun}`,
  )
    .bind(summary.week, JSON.stringify(skipDomains))
    .all<{ id: string; email: string; name: string | null }>();
  for (const p of people) {
    summary.considered++;
    try {
      const preview = renderDigest(env, p.name, await collectDigest(env, p.id, now), now);
      let sent = 0;
      if (preview.isEmpty) {
        summary.empty++;
      } else {
        const r = await sendEmail(env, { to: p.email, subject: preview.subject, text: preview.text, demoNote: `Weekly digest for the sample lead ${p.email}.` });
        sent = r.sent ? 1 : 0;
        if (r.sent) summary.sent++;
      }
      await env.DB.prepare('INSERT OR IGNORE INTO digest_log (user_id, week, chapters, sent) VALUES (?, ?, ?, ?)')
        .bind(p.id, summary.week, preview.chapters.length, sent)
        .run();
    } catch (e) {
      // Not logged, so the next run of the day retries this person.
      summary.failed++;
      console.error('digest failed', p.id, e instanceof Error ? e.message : e);
    }
  }
  console.log('weekly digest', JSON.stringify(summary));
  return summary;
}

async function settingsFor(env: Env, user: { id: string; name: string | null }): Promise<DigestSettings> {
  const [chapters, pref, last] = await Promise.all([
    collectDigest(env, user.id),
    env.DB.prepare('SELECT weekly FROM digest_prefs WHERE user_id = ?').bind(user.id).first<{ weekly: number }>(),
    env.DB.prepare('SELECT MAX(created_at) AS at FROM digest_log WHERE user_id = ? AND sent = 1').bind(user.id).first<{ at: string | null }>(),
  ]);
  const isLead = chapters.length > 0;
  return {
    isLead,
    enabled: (pref?.weekly ?? 1) === 1,
    lastSentAt: last?.at ?? null,
    preview: isLead ? renderDigest(env, user.name, chapters) : null,
  };
}

/** GET / PUT /chapters/digest and POST /chapters/digest/test. Registered before /:slug. */
export function registerDigest(app: Hono<AppEnv>) {
  app.get('/digest', async (c) => {
    const user = requireUser(c);
    return c.json({ settings: await settingsFor(c.env, user) });
  });

  app.put('/digest', async (c) => {
    const user = requireUser(c);
    const { enabled } = await body(c, DigestPrefSchema);
    await c.env.DB.prepare(
      `INSERT INTO digest_prefs (user_id, weekly) VALUES (?, ?)
       ON CONFLICT(user_id) DO UPDATE SET weekly = excluded.weekly, updated_at = datetime('now')`,
    )
      .bind(user.id, enabled ? 1 : 0)
      .run();
    return c.json({ settings: await settingsFor(c.env, user) });
  });

  /** Email the caller their digest now (even if quiet), to see what it looks like. */
  app.post('/digest/test', async (c) => {
    const user = requireUser(c);
    const settings = await settingsFor(c.env, user);
    if (!settings.isLead || !settings.preview) throw new HttpError(409, 'not_lead', 'The digest is for chapter leads and co-leads');
    const recent = await c.env.DB.prepare(
      `SELECT 1 FROM digest_prefs WHERE user_id = ? AND test_sent_at > datetime('now', ?)`,
    )
      .bind(user.id, `-${DIGEST_LIMITS.testEveryMinutes} minutes`)
      .first();
    if (recent) throw new HttpError(429, 'too_soon', `One test every ${DIGEST_LIMITS.testEveryMinutes} minutes`);
    const r = await sendEmail(c.env, {
      to: user.email,
      subject: `[Test] ${settings.preview.subject}`,
      text: settings.preview.text,
      demoNote: `Test digest for the sample lead ${user.email}.`,
    });
    await c.env.DB.prepare(
      `INSERT INTO digest_prefs (user_id, test_sent_at) VALUES (?, datetime('now'))
       ON CONFLICT(user_id) DO UPDATE SET test_sent_at = datetime('now')`,
    )
      .bind(user.id)
      .run();
    return c.json({ sent: r.sent, deliveredTo: r.deliveredTo ?? null });
  });
}
