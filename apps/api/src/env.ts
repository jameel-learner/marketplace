import type { Role } from '@bridge/shared';

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  APP_ENV: 'development' | 'production';
  ALLOWED_ORIGINS: string;
  EMAIL_FROM: string;
  RESEND_API_KEY?: string;
  OTP_PEPPER?: string;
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
