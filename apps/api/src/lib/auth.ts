/**
 * Passwordless email OTP + opaque sessions (ADR-004).
 * Uses only SHA-256 and random bytes, so every request stays far below the
 * Workers free-tier 10 ms CPU limit (a slow password hash would not).
 *
 * @feature P1 S1
 */
import type { Role } from '@bridge/shared';
import type { Env, RoleGrant, SessionUser } from '../env';

export const OTP_TTL_MS = 10 * 60 * 1000;
export const OTP_RESEND_MS = 60 * 1000;
export const OTP_MAX_ATTEMPTS = 5;
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export async function sha256(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function randomCode(): string {
  const n = crypto.getRandomValues(new Uint32Array(1))[0]! % 1_000_000;
  return n.toString().padStart(6, '0');
}

export function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export const otpHash = (env: Env, email: string, code: string) =>
  sha256(`${email}:${code}:${env.OTP_PEPPER ?? ''}`);

export async function createSession(env: Env, userId: string): Promise<string> {
  const token = randomToken();
  const now = Date.now();
  await env.DB.prepare('INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)')
    .bind(await sha256(token), userId, now + SESSION_TTL_MS, now)
    .run();
  return token;
}

export async function loadSession(env: Env, token: string): Promise<SessionUser | null> {
  const tokenHash = await sha256(token);
  const row = await env.DB.prepare(
    `SELECT u.id, u.email, u.name, u.status, s.expires_at
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ?`,
  )
    .bind(tokenHash)
    .first<{ id: string; email: string; name: string | null; status: string; expires_at: number }>();
  if (!row || row.expires_at < Date.now() || row.status !== 'active') return null;
  return { id: row.id, email: row.email, name: row.name, grants: await loadGrants(env, row.id), tokenHash };
}

export async function loadGrants(env: Env, userId: string): Promise<RoleGrant[]> {
  const { results } = await env.DB.prepare('SELECT role, industry_id FROM user_roles WHERE user_id = ?')
    .bind(userId)
    .all<{ role: Role; industry_id: string }>();
  return results.map((r) => ({ role: r.role, industryId: r.industry_id }));
}
