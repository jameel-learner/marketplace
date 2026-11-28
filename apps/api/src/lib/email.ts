/**
 * Outbound email behind one function so the provider can be swapped (ADR-005, ADR-011).
 *
 * Drivers, first configured wins:
 *   1. Gmail / any SMTP server: SMTP_USER + SMTP_PASS (Gmail App Password), sent over
 *      Cloudflare TCP sockets (implicit TLS on 465 by default). From = SMTP_USER.
 *   2. Resend HTTP API: RESEND_API_KEY. From = EMAIL_FROM.
 *   3. None: development returns false (caller shows the OTP); production fails with 503.
 *
 * Demo inbox: mail to a seed address (domains in SEED_EMAIL_DOMAINS, e.g. example.com) is
 * delivered to DEMO_INBOX instead, so the owner can sign in as any sample account.
 *
 * @feature N1
 */
import { connect } from 'cloudflare:sockets';
import type { Env } from '../env';
import { HttpError } from './http';

export interface Email {
  to: string;
  subject: string;
  text: string;
  /** Note put above the text when a sample account's mail is redirected to DEMO_INBOX. */
  demoNote?: string;
}

export interface SendResult {
  sent: boolean;
  /** Where it actually went (masked for display), when it differs from `to` or when sent. */
  deliveredTo?: string;
  demo?: boolean;
}

export function seedDomains(env: Env): string[] {
  return (env.SEED_EMAIL_DOMAINS ?? '').split(',').map((d) => d.trim().toLowerCase()).filter(Boolean);
}

export function isSeedAddress(env: Env, email: string): boolean {
  const domain = email.split('@')[1]?.toLowerCase() ?? '';
  return seedDomains(env).includes(domain);
}

export function maskEmail(email: string): string {
  const [user = '', domain = ''] = email.split('@');
  return `${user.slice(0, 2)}${'•'.repeat(Math.max(1, user.length - 2))}@${domain}`;
}

export async function sendEmail(env: Env, email: Email): Promise<SendResult> {
  let { to, subject } = email;
  let text = email.text;
  const demo = isSeedAddress(env, to) && !!env.DEMO_INBOX;
  if (demo) {
    text = `${email.demoNote ?? `This sign-in is for the sample account ${to}.`}\n\n${text}`;
    subject = `[Bridge demo: ${to}] ${subject}`;
    to = env.DEMO_INBOX!;
  }

  if (env.SMTP_USER && env.SMTP_PASS) {
    await sendSmtp(env, { to, subject, text });
    return { sent: true, deliveredTo: maskEmail(to), demo };
  }
  if (env.RESEND_API_KEY) {
    await sendResend(env, { to, subject, text });
    return { sent: true, deliveredTo: maskEmail(to), demo };
  }
  if (env.APP_ENV === 'development') return { sent: false };
  throw new HttpError(503, 'email_unconfigured', 'Email is not configured on this server');
}

// ── Resend ──────────────────────────────────────────────────────────────────

async function sendResend(env: Env, e: Email): Promise<void> {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.EMAIL_FROM, to: [e.to], subject: e.subject, text: e.text }),
  });
  if (!res.ok) {
    console.error('resend failed', res.status, await res.text());
    throw new HttpError(503, 'email_failed', 'Could not send email, try again shortly');
  }
}

// ── SMTP (Gmail) over Cloudflare TCP sockets ────────────────────────────────

const enc = new TextEncoder();
const dec = new TextDecoder();

/** Encode a header value as RFC 2047 UTF-8 when it is not plain ASCII. */
function header(value: string): string {
  return /^[\x20-\x7e]*$/.test(value) ? value : `=?UTF-8?B?${btoa(String.fromCharCode(...enc.encode(value)))}?=`;
}

export function buildMessage(from: string, e: Email, now = new Date()): string {
  const body = e.text
    .replace(/\r?\n/g, '\r\n')
    .split('\r\n')
    .map((l) => (l.startsWith('.') ? `.${l}` : l)) // dot-stuffing
    .join('\r\n');
  const host = from.split('@')[1] ?? 'bridge.local';
  return [
    `From: Bridge <${from}>`,
    `To: <${e.to}>`,
    `Subject: ${header(e.subject)}`,
    `Date: ${now.toUTCString()}`,
    `Message-ID: <${crypto.randomUUID()}@${host}>`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=utf-8',
    'Content-Transfer-Encoding: 8bit',
    '',
    body,
  ].join('\r\n');
}

async function sendSmtp(env: Env, e: Email): Promise<void> {
  const hostname = env.SMTP_HOST || 'smtp.gmail.com';
  const port = Number(env.SMTP_PORT || 465);
  const mode = (env.SMTP_SECURE || (port === 465 ? 'on' : 'starttls')) as 'on' | 'off' | 'starttls';
  const user = env.SMTP_USER!;

  let socket = connect({ hostname, port }, { secureTransport: mode, allowHalfOpen: false });
  let reader = socket.readable.getReader();
  let writer = socket.writable.getWriter();
  let buf = '';

  const read = async (): Promise<{ code: number; text: string }> => {
    for (;;) {
      const lines = buf.split('\r\n');
      for (let i = 0; i < lines.length - 1; i++) {
        if (/^\d{3}(?: |$)/.test(lines[i]!)) {
          const consumed = lines.slice(0, i + 1).join('\r\n') + '\r\n';
          buf = buf.slice(consumed.length);
          return { code: Number(lines[i]!.slice(0, 3)), text: consumed.trim() };
        }
      }
      const { value, done } = await reader.read();
      if (done) throw new Error('SMTP connection closed');
      buf += dec.decode(value, { stream: true });
    }
  };
  const send = async (line: string, expect: number[], redact = false) => {
    await writer.write(enc.encode(`${line}\r\n`));
    const r = await read();
    if (!expect.includes(r.code)) {
      throw new Error(`SMTP ${redact ? line.split(' ')[0] : line} -> ${r.text}`);
    }
    return r;
  };

  const run = async () => {
    const greet = await read();
    if (greet.code !== 220) throw new Error(`SMTP greeting ${greet.text}`);
    await send('EHLO bridge', [250]);
    if (mode === 'starttls') {
      await send('STARTTLS', [220]);
      reader.releaseLock();
      writer.releaseLock();
      socket = socket.startTls();
      reader = socket.readable.getReader();
      writer = socket.writable.getWriter();
      await send('EHLO bridge', [250]);
    }
    await send(`AUTH PLAIN ${btoa(`\0${user}\0${env.SMTP_PASS}`)}`, [235], true);
    await send(`MAIL FROM:<${user}>`, [250]);
    await send(`RCPT TO:<${e.to}>`, [250, 251]);
    await send('DATA', [354]);
    await send(`${buildMessage(user, e)}\r\n.`, [250]);
    await writer.write(enc.encode('QUIT\r\n')).catch(() => undefined);
  };

  try {
    await Promise.race([
      run(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('SMTP timeout')), 15_000)),
    ]);
  } catch (err) {
    console.error('smtp failed', err instanceof Error ? err.message : err);
    throw new HttpError(503, 'email_failed', 'Could not send email, try again shortly');
  } finally {
    socket.close().catch(() => undefined);
  }
}
