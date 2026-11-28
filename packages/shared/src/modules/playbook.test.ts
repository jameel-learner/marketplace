/** Job-search playbook: the default and the edit schema (ADR-027). @feature CH12 */
import { describe, expect, it } from 'vitest';
import { DEFAULT_PLAYBOOK, PLAYBOOK_LIMITS, PlaybookSchema } from './playbook';

describe('playbook (CH12)', () => {
  it('the default starts with a referral and has stable, unique ids', () => {
    expect(DEFAULT_PLAYBOOK[0]?.title).toMatch(/referral/i);
    const ids = DEFAULT_PLAYBOOK.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => /^default-\d+$/.test(id))).toBe(true);
    expect(DEFAULT_PLAYBOOK.length).toBeLessThanOrEqual(PLAYBOOK_LIMITS.maxSteps);
  });
  it('accepts an empty list (back to the default) and caps steps and lengths', () => {
    expect(PlaybookSchema.parse({ steps: [] }).steps).toEqual([]);
    const ok = { title: 'Prepare', body: 'Ten or more characters here.' };
    expect(PlaybookSchema.parse({ steps: [ok] }).steps[0]?.serviceId).toBeNull();
    expect(PlaybookSchema.safeParse({ steps: Array.from({ length: 13 }, () => ok) }).success).toBe(false);
    expect(PlaybookSchema.safeParse({ steps: [{ ...ok, title: 'x' }] }).success).toBe(false);
  });
});
