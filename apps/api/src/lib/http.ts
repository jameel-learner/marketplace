import type { Context } from 'hono';
import type { z } from 'zod';
import type { Role } from '@bridge/shared';
import type { AppEnv, SessionUser } from '../env';

export class HttpError extends Error {
  constructor(
    public status: 400 | 401 | 403 | 404 | 409 | 422 | 429 | 503,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

/** Parse and validate a JSON body; 422 with the first issue on failure. */
export async function body<S extends z.ZodType>(c: Context<AppEnv>, schema: S): Promise<z.infer<S>> {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    throw new HttpError(400, 'bad_json', 'Request body must be JSON');
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const where = issue?.path.length ? `${issue.path.join('.')}: ` : '';
    throw new HttpError(422, 'invalid', `${where}${issue?.message ?? 'Invalid input'}`);
  }
  return parsed.data;
}

export function requireUser(c: Context<AppEnv>): SessionUser {
  const user = c.get('user');
  if (!user) throw new HttpError(401, 'unauthenticated', 'Sign in to continue');
  return user;
}

/**
 * True when the user holds `role` for `industryId`. super_admin implies admin
 * everywhere; a grant with industryId '*' covers every industry.
 */
export function hasRole(user: SessionUser | null, role: Role, industryId?: string): boolean {
  if (!user) return false;
  return user.grants.some((g) => {
    const roleOk = g.role === role || (role === 'admin' && g.role === 'super_admin');
    const industryOk = industryId === undefined || g.industryId === '*' || g.industryId === industryId;
    return roleOk && industryOk;
  });
}

export function requireRole(c: Context<AppEnv>, role: Role, industryId?: string): SessionUser {
  const user = requireUser(c);
  if (!hasRole(user, role, industryId)) {
    throw new HttpError(403, 'forbidden', `This needs the ${role} role`);
  }
  return user;
}

/** Industries an admin may act on; null = all. */
export function adminIndustries(user: SessionUser): string[] | null {
  const grants = user.grants.filter((g) => g.role === 'admin' || g.role === 'super_admin');
  if (grants.some((g) => g.industryId === '*')) return null;
  return grants.map((g) => g.industryId);
}

export const newId = (prefix: string) => `${prefix}-${crypto.randomUUID().slice(0, 13)}`;
