/** Referrals: company matching, request consent, FL7 rules, module dependency (ADR-024). @feature RF1 RF2 RF5 FL7 PL2 */
import { describe, expect, it } from 'vitest';
import { REFERRAL_FLOW, canTransition, nextStates } from '../flows';
import { parseModules } from './index';
import { ReferralRequestSchema, WorkplaceSchema, companyKey } from './referrals';

describe('companies (RF1)', () => {
  it('matches names regardless of case, punctuation and legal suffixes', () => {
    expect(companyKey('Crescent Fintech Pvt. Ltd.')).toBe('crescent fintech');
    expect(companyKey('CRESCENT FINTECH')).toBe('crescent fintech');
    expect(companyKey('Zephyr Systems, Inc')).toBe('zephyr systems');
  });
  it('workplace can be cleared with a null company', () => {
    expect(WorkplaceSchema.parse({ companyName: null }).companyName).toBeNull();
    expect(WorkplaceSchema.safeParse({ companyName: 'Ltd' }).success).toBe(false);
  });
});

describe('referral request (RF2)', () => {
  const base = { companyName: 'Qalam AI Labs', roleTitle: 'RAG Engineer', note: 'Three months of hands-on RAG work, reviewed in the chapter.' };
  it('needs consent to share the profile', () => {
    expect(ReferralRequestSchema.safeParse({ ...base, shareProfile: false }).success).toBe(false);
    expect(ReferralRequestSchema.safeParse(base).success).toBe(false);
    expect(ReferralRequestSchema.parse({ ...base, shareProfile: true })).toMatchObject({ chapterId: null, postInChapter: false, jobUrl: null });
  });
});

describe('FL7 referral flow', () => {
  it('routed people claim; only the requester records a hire', () => {
    expect(nextStates(REFERRAL_FLOW, 'open', 'referrer')).toEqual(['claimed']);
    expect(nextStates(REFERRAL_FLOW, 'claimed', 'referrer')).toEqual(['open', 'referred']);
    expect(canTransition(REFERRAL_FLOW, 'interviewing', 'hired', 'referrer')).toBe(false);
    expect(canTransition(REFERRAL_FLOW, 'interviewing', 'hired', 'author')).toBe(true);
    expect(nextStates(REFERRAL_FLOW, 'hired', 'author')).toEqual([]);
  });
});

describe('module dependency (PL2)', () => {
  it('referrals is off unless chapters is on', () => {
    expect(parseModules('referrals')).toEqual([]);
    expect(parseModules('chapters,referrals')).toEqual(['chapters', 'referrals']);
  });
});
