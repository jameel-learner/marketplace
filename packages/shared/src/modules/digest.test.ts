/** Weekly lead digest: the week key that makes sending idempotent (ADR-029). @feature CH11 */
import { describe, expect, it } from 'vitest';
import { DIGEST_LIMITS, DigestPrefSchema, digestWeek } from './digest';

describe('digest week (CH11)', () => {
  it('is the Monday (UTC) of the week, for every day of that week', () => {
    expect(digestWeek(new Date(Date.UTC(2026, 10, 23, 3, 30)))).toBe('2026-11-23'); // Monday 03:30
    expect(digestWeek(new Date(Date.UTC(2026, 10, 28, 12)))).toBe('2026-11-23'); // Saturday
    expect(digestWeek(new Date(Date.UTC(2026, 10, 29, 23, 59)))).toBe('2026-11-23'); // Sunday night
    expect(digestWeek(new Date(Date.UTC(2026, 10, 30, 0, 0)))).toBe('2026-11-30'); // next Monday
    expect(digestWeek(new Date(Date.UTC(2027, 0, 1)))).toBe('2026-12-28'); // across a year end
  });
  it('stays inside the free plan per run, and the preference is a boolean', () => {
    expect(DIGEST_LIMITS.perRun * 4).toBeLessThan(50); // ~4 connections per digest (2 D1, 1 email, 1 log)
    expect(DigestPrefSchema.safeParse({ enabled: 'yes' }).success).toBe(false);
  });
});
