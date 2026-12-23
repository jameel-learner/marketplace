/**
 * Sample data only inside Help (H7, ADR-031). With SAMPLE_DATA = "help-only", every live list leaves out rows owned
 * by sample accounts (addresses in SEED_EMAIL_DOMAINS); the Help showcase still reads them. Nothing is deleted:
 * set SAMPLE_DATA to "visible" (the local default) to show them again.
 *
 * @feature HL4
 */
import type { Env } from '../env';
import { seedDomains } from './email';

export const samplesHidden = (env: Env) => env.SAMPLE_DATA === 'help-only';

/** Domains as SQL literals; config only, and checked so nothing but a plain domain is ever inlined. */
const domainList = (env: Env) => seedDomains(env).filter((d) => /^[a-z0-9.-]+$/.test(d));

/** SQL condition: the user id in `col` is a sample account. */
export function isSampleUser(env: Env, col: string): string {
  const ds = domainList(env);
  if (ds.length === 0) return '0';
  return `EXISTS (SELECT 1 FROM users su WHERE su.id = ${col} AND (${ds.map((d) => `lower(su.email) LIKE '%@${d}'`).join(' OR ')}))`;
}

/** SQL condition for live lists: true when samples are visible, otherwise "the owner in `col` is not a sample". */
export function notSample(env: Env, col: string): string {
  return samplesHidden(env) ? `NOT ${isSampleUser(env, col)}` : '1';
}
