/**
 * Outbound email behind one function so the provider can be swapped (ADR-005).
 * Production: Resend HTTP API (free tier 3,000 emails/month).
 * Development without a key: nothing is sent; the caller exposes the OTP instead.
 *
 * @feature N1
 */
import type { Env } from '../env';
import { HttpError } from './http';

export interface Email {
  to: string;
  subject: string;
  text: string;
}

/** Returns false when no provider is configured (development fallback). */
export async function sendEmail(env: Env, email: Email): Promise<boolean> {
  if (!env.RESEND_API_KEY) {
    if (env.APP_ENV === 'development') return false;
    throw new HttpError(503, 'email_unconfigured', 'Email is not configured on this server');
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.EMAIL_FROM, to: [email.to], subject: email.subject, text: email.text }),
  });
  if (!res.ok) {
    console.error('email send failed', res.status, await res.text());
    throw new HttpError(503, 'email_failed', 'Could not send email, try again shortly');
  }
  return true;
}
