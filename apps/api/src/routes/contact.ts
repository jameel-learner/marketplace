/**
 * U9 Contact page (ADR-035): a short message with consent, emailed to the platform inbox (CONTACT_INBOX, else the
 * sending Gmail account, SMTP_USER) and stored so it is not lost if email fails. The IP is never stored: only a salted
 * hash, for the daily limit. Nothing is saved without consent (F4).
 *
 * @feature U9
 */
import { Hono } from 'hono';
import { CONTACT_LIMITS, CONTACT_TOPIC_LABELS, ContactSchema } from '@bridge/shared';
import type { AppEnv } from '../env';
import { sendEmail } from '../lib/email';
import { HttpError, body, newId } from '../lib/http';

export const contact = new Hono<AppEnv>();

async function sha(s: string) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

contact.post('/', async (c) => {
  const input = await body(c, ContactSchema);
  const user = c.get('user');
  const ip = c.req.header('CF-Connecting-IP') ?? c.req.header('X-Forwarded-For') ?? 'local';
  const who = user ? `u:${user.id}` : `ip:${(await sha(`${c.env.OTP_PEPPER ?? 'bridge'}:${ip}`)).slice(0, 16)}`;
  const [mine, all] = await Promise.all([
    c.env.DB.prepare("SELECT COUNT(*) AS n FROM contact_messages WHERE who = ? AND created_at > datetime('now', '-1 day')").bind(who).first<{ n: number }>(),
    c.env.DB.prepare("SELECT COUNT(*) AS n FROM contact_messages WHERE created_at > datetime('now', '-1 day')").first<{ n: number }>(),
  ]);
  if ((mine?.n ?? 0) >= CONTACT_LIMITS.perSenderDay) throw new HttpError(429, 'rate_limited', 'You have sent a few messages today already. We will reply soon.');
  if ((all?.n ?? 0) >= CONTACT_LIMITS.globalDay) throw new HttpError(429, 'rate_limited', 'The contact form is busy today. Please try again tomorrow.');

  const id = newId('cm');
  await c.env.DB.prepare(
    "INSERT INTO contact_messages (id, name, email, topic, message, user_id, who, consent_at) VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))",
  )
    .bind(id, input.name, input.email, input.topic, input.message, user?.id ?? null, who)
    .run();

  const inbox = c.env.CONTACT_INBOX ?? c.env.SMTP_USER;
  let emailed = false;
  if (inbox) {
    const r = await sendEmail(c.env, {
      to: inbox,
      subject: `[Bridge contact] ${CONTACT_TOPIC_LABELS[input.topic]}: ${input.name}`,
      text: `From: ${input.name} <${input.email}>${user ? ` (signed in, ${user.id})` : ''}\nTopic: ${CONTACT_TOPIC_LABELS[input.topic]}\nMessage id: ${id}\n\n${input.message}\n\nThey agreed to Bridge keeping these details to reply. Reply to them directly at ${input.email}.`,
    }).catch(() => ({ sent: false }));
    emailed = r.sent;
    if (emailed) await c.env.DB.prepare('UPDATE contact_messages SET emailed = 1 WHERE id = ?').bind(id).run();
  }
  return c.json({ ok: true as const, emailed }, 201);
});
