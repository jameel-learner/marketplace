/** Recognition: rules as data, month helpers, module dependency (ADR-021, ADR-025). @feature RC1 RC2 PL2 */
import { describe, expect, it } from 'vitest';
import { MODULE_REGISTRY, parseModules } from './index';
import { POINT_RULES, POINT_RULE_IDS, isMonth, monthOf } from './recognition';

describe('point rules (RC1)', () => {
  it('every rule has a label and positive points; a hire is worth the most', () => {
    for (const id of POINT_RULE_IDS) {
      expect(POINT_RULES[id].points).toBeGreaterThan(0);
      expect(POINT_RULES[id].label.length).toBeGreaterThan(3);
    }
    expect(Math.max(...POINT_RULE_IDS.map((id) => POINT_RULES[id].points))).toBe(POINT_RULES.referral_hired.points);
  });
});

describe('months (RC2)', () => {
  it('formats and validates YYYY-MM in UTC', () => {
    expect(monthOf(new Date(Date.UTC(2026, 10, 30, 23, 0)))).toBe('2026-11');
    expect(isMonth('2026-11')).toBe(true);
    expect(isMonth('2026-13')).toBe(false);
    expect(isMonth('26-11')).toBe(false);
    expect(isMonth(undefined)).toBe(false);
  });
});

describe('modules (PL2)', () => {
  it('recognition needs chapters, and every v3 module is registered', () => {
    expect(parseModules('recognition')).toEqual([]);
    expect(parseModules('chapters,referrals,recognition')).toEqual(['chapters', 'referrals', 'recognition']);
    expect(MODULE_REGISTRY.map((m) => m.id)).toEqual(['chapters', 'referrals', 'recognition', 'help']);
    // Help depends on nothing: it explains whatever is switched on.
    expect(parseModules('help')).toEqual(['help']);
  });
});
