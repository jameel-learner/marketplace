import type { Role } from '@bridge/shared';

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  APP_ENV: 'development' | 'production';
  ALLOWED_ORIGINS: string;
  EMAIL_FROM: string;
  RESEND_API_KEY?: string;
  OTP_PEPPER?: string;
  /** Gmail / SMTP driver (secrets). SMTP_PASS is a Gmail App Password. */
  SMTP_USER?: string;
  /** U9: inbox for Contact page messages (secret); defaults to SMTP_USER. */
  CONTACT_INBOX?: string;
  SMTP_PASS?: string;
  SMTP_HOST?: string;
  SMTP_PORT?: string;
  SMTP_SECURE?: 'on' | 'off' | 'starttls';
  /** Comma-separated domains of sample accounts, e.g. "example.com,bridge.example". */
  SEED_EMAIL_DOMAINS?: string;
  /** Inbox that receives sign-in codes for sample accounts (secret: owner's address). */
  DEMO_INBOX?: string;
  /** T6 (temporary): "on" lets sample accounts sign in without a code. */
  DEMO_LOGIN?: string;
  /** H7 (ADR-031): "help-only" hides sample accounts' rows from live lists (Help still shows them); "visible" shows them. */
  SAMPLE_DATA?: string;
  /** PL2: comma-separated enabled modules, e.g. "chapters" (ADR-017). Empty on v2. */
  MODULES?: string;
  /** PL1: stamped by `pnpm deploy` (scripts/deploy.mjs); unset in local dev. */
  BUILD_BRANCH?: string;
  BUILD_COMMIT?: string;
  /** CH11: public site address for links in emails, e.g. https://bridge.<subdomain>.workers.dev. */
  APP_URL?: string;
  /** CH11 (testing only): "on" also sends digests to sample accounts (they go to DEMO_INBOX). */
  DIGEST_SAMPLES?: string;
  /** HL5 (ADR-030): OpenRouter key (secret); without it Help answers with keyword search. */
  OPENROUTER_API_KEY?: string;
  /** Global free-text answers per day (default 300). */
  HELP_DAILY_LIMIT?: string;
  HELP_MODEL?: string;
  HELP_EMBED_MODEL?: string;
}

export interface RoleGrant {
  role: Role;
  /** '*' = every industry */
  industryId: string;
}

export interface SessionUser {
  id: string;
  email: string;
  name: string | null;
  grants: RoleGrant[];
  tokenHash: string;
}

export interface AppEnv {
  Bindings: Env;
  Variables: { user: SessionUser | null };
}
