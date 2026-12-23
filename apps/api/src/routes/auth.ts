/** @feature P1 S1 T6 */
import { Hono, type Context } from 'hono';
import { deleteCookie, setCookie } from 'hono/cookie';
import { DemoLoginSchema, OtpRequestSchema, OtpVerifySchema, SESSION_COOKIE } from '@bridge/shared';
import type { AppEnv } from '../env';
import {
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_MS,
  OTP_TTL_MS,
  SESSION_TTL_MS,
  createSession,
  otpHash,
  randomCode,
} from '../lib/auth';
import { isSeedAddress, seedDomains, sendEmail } from '../lib/email';
import { HttpError, body, newId } from '../lib/http';
import { getMe } from '../lib/repo';

export const auth = new Hono<AppEnv>();

auth.post('/otp/request', async (c) => {
  const { email: rawEmail } = await body(c, OtpRequestSchema);
  const email = rawEmail.toLowerCase();
  // ADR-032: in production with no demo inbox, sample accounts are Help examples only; no code is sent (or bounced).
  if (c.env.APP_ENV === 'production' && !c.env.DEMO_INBOX && isSeedAddress(c.env, email)) {
    throw new HttpError(403, 'sample_account', 'This is a sample account used for Help examples. Sign in with your own email.');
  }
  const now = Date.now();
  const existing = await c.env.DB.prepare('SELECT created_at FROM otp_codes WHERE email = ?')
    .bind(email)
    .first<{ created_at: number }>();
  if (existing && now - existing.created_at < OTP_RESEND_MS) {
    throw new HttpError(429, 'too_soon', 'Please wait a minute before requesting another code');
  }
  const code = randomCode();
  await c.env.DB.prepare(
    `INSERT INTO otp_codes (email, code_hash, expires_at, attempts, created_at) VALUES (?, ?, ?, 0, ?)
     ON CONFLICT(email) DO UPDATE SET code_hash = excluded.code_hash, expires_at = excluded.expires_at,
       attempts = 0, created_at = excluded.created_at`,
  )
    .bind(email, await otpHash(c.env, email, code), now + OTP_TTL_MS, now)
    .run();

  const result = await sendEmail(c.env, {
    to: email,
    subject: `Your Bridge sign-in code: ${code}`,
    text: `Your Bridge sign-in code is ${code}. It expires in 10 minutes. If you did not ask for it, ignore this email.`,
  });
  // Development without an email driver: hand the code back to the client.
  if (!result.sent) return c.json({ ok: true, devCode: code });
  return c.json({ ok: true, deliveredTo: result.deliveredTo, demo: result.demo ?? false });
});

auth.post('/otp/verify', async (c) => {
  const input = await body(c, OtpVerifySchema);
  const email = input.email.toLowerCase();
  const row = await c.env.DB.prepare('SELECT code_hash, expires_at, attempts FROM otp_codes WHERE email = ?')
    .bind(email)
    .first<{ code_hash: string; expires_at: number; attempts: number }>();
  if (!row || row.expires_at < Date.now() || row.attempts >= OTP_MAX_ATTEMPTS) {
    throw new HttpError(401, 'code_expired', 'That code has expired. Request a new one.');
  }
  if (row.code_hash !== (await otpHash(c.env, email, input.code))) {
    await c.env.DB.prepare('UPDATE otp_codes SET attempts = attempts + 1 WHERE email = ?').bind(email).run();
    throw new HttpError(401, 'code_wrong', 'That code is not right');
  }
  await c.env.DB.prepare('DELETE FROM otp_codes WHERE email = ?').bind(email).run();

  let user = await c.env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first<{ id: string }>();
  if (!user) {
    user = { id: newId('usr') };
    await c.env.DB.prepare('INSERT INTO users (id, email) VALUES (?, ?)').bind(user.id, email).run();
  }
  return issueSession(c, user.id, input.client);
});

/** Creates a session and returns it as a cookie (web) or token (mobile). */
async function issueSession(c: Context<AppEnv>, userId: string, client: 'web' | 'mobile') {
  const token = await createSession(c.env, userId);
  const me = await getMe(c.env, userId);
  if (client === 'mobile') return c.json({ me, token });
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    secure: c.env.APP_ENV !== 'development',
    sameSite: 'Lax',
    path: '/',
    maxAge: SESSION_TTL_MS / 1000,
  });
  return c.json({ me });
}

/**
 * T6 (temporary): what the sign-in screens may offer. Demo login is on only when
 * DEMO_LOGIN = "on", and only for sample-account domains.
 */
auth.get('/config', (c) =>
  c.json({
    demoLogin: c.env.DEMO_LOGIN === 'on',
    seedDomains: c.env.DEMO_LOGIN === 'on' ? seedDomains(c.env) : [],
  }),
);

/**
 * T6 (temporary): sign in as a sample account without a code, so each dashboard can be
 * tried while real email is being set up. Refused for real addresses and for
 * super admins. Turn off with DEMO_LOGIN = "off".
 * @feature T6
 */
auth.post('/demo-login', async (c) => {
  if (c.env.DEMO_LOGIN !== 'on') throw new HttpError(404, 'not_found', 'Demo login is turned off');
  const input = await body(c, DemoLoginSchema);
  const email = input.email.toLowerCase();
  if (!isSeedAddress(c.env, email)) throw new HttpError(403, 'forbidden', 'Demo login only works for sample accounts');
  const user = await c.env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first<{ id: string }>();
  if (!user) throw new HttpError(404, 'not_found', 'No sample account with that email');
  const superAdmin = await c.env.DB.prepare("SELECT 1 AS x FROM user_roles WHERE user_id = ? AND role = 'super_admin'")
    .bind(user.id)
    .first();
  if (superAdmin) throw new HttpError(403, 'forbidden', 'Demo login is not available for super admins');
  await c.env.DB.prepare("INSERT INTO audit_log (actor_id, flow, entity_id, to_state, note) VALUES (?, 'auth', ?, 'demo_login', ?)")
    .bind(user.id, user.id, c.req.header('CF-Connecting-IP') ?? null)
    .run();
  return issueSession(c, user.id, input.client);
});

auth.post('/logout', async (c) => {
  const user = c.get('user');
  if (user) await c.env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(user.tokenHash).run();
  deleteCookie(c, SESSION_COOKIE, { path: '/' });
  return c.json({ ok: true });
});
