import { describe, expect, it } from 'vitest';
import { canTransition, nextStates, ENROLLMENT_FLOW, OFFER_FLOW, SERVICE_FLOW } from './flows';
import { rankServices, scoreMatch, type MatchSeeker, type MatchService } from './matching';

describe('flows', () => {
  it('every transition references declared states', () => {
    for (const flow of [OFFER_FLOW, SERVICE_FLOW, ENROLLMENT_FLOW]) {
      const states = new Set<string>(flow.states);
      expect(states.has(flow.initial)).toBe(true);
      for (const t of flow.transitions) {
        expect(states.has(t.from), `${flow.id}: ${t.from}`).toBe(true);
        expect(states.has(t.to), `${flow.id}: ${t.to}`).toBe(true);
      }
    }
  });

  it('only a provider can approve a service, only an admin can publish it', () => {
    expect(canTransition(SERVICE_FLOW, 'pending_approval', 'approved', 'provider')).toBe(true);
    expect(canTransition(SERVICE_FLOW, 'pending_approval', 'approved', 'admin')).toBe(false);
    expect(canTransition(SERVICE_FLOW, 'approved', 'published', 'admin')).toBe(true);
    expect(canTransition(SERVICE_FLOW, 'draft', 'published', 'admin')).toBe(false);
  });

  it('lists next states per actor', () => {
    expect(nextStates(OFFER_FLOW, 'under_review', 'admin').sort()).toEqual(['declined', 'in_design']);
    expect(nextStates(OFFER_FLOW, 'under_review', 'provider')).toEqual([]);
  });
});

describe('matching', () => {
  const rizwan: MatchSeeker = {
    goalType: 'job',
    targetSkillIds: ['playwright', 'api-testing', 'ci-cd'],
    level: 'intermediate',
    urgency: 'high',
    preferredMode: 'online',
    availability: ['weekends'],
  };
  const base: Omit<MatchService, 'id'> = {
    serviceType: 'training',
    skillIds: [],
    level: 'intermediate',
    mode: 'online',
    schedule: 'weekends',
    seats: 30,
    seatsTaken: 0,
    providerRating: 4.5,
  };

  it('ranks the service covering the skill gaps first and explains why', () => {
    const sdet = { ...base, id: 'sdet', serviceType: 'program' as const, skillIds: ['playwright', 'api-testing'] };
    const bi = { ...base, id: 'bi', skillIds: ['power-bi'] };
    const [first] = rankServices(rizwan, [bi, sdet], { playwright: 'Playwright', 'api-testing': 'API testing' });
    expect(first?.serviceId).toBe('sdet');
    expect(first?.reasons[0]).toBe('Covers Playwright and API testing from your skill gaps');
  });

  it('drops full and mode-incompatible services', () => {
    const full = { ...base, id: 'full', seats: 10, seatsTaken: 10 };
    const onsite = { ...base, id: 'onsite', mode: 'in_person' as const };
    expect(rankServices(rizwan, [full, onsite])).toEqual([]);
  });

  it('boosts income-generating services for urgent seekers', () => {
    const job = scoreMatch(rizwan, { ...base, id: 'job', serviceType: 'job_opening' });
    const workshop = scoreMatch(rizwan, { ...base, id: 'ws', serviceType: 'workshop' });
    expect(job.score).toBeGreaterThan(workshop.score);
    expect(job.reasons).toContain('Brings income soon, matching your urgency');
  });

  it('scores stay within 0-100', () => {
    const r = scoreMatch(rizwan, { ...base, id: 'x', serviceType: 'job_opening', skillIds: rizwan.targetSkillIds, providerRating: 5 });
    expect(r.score).toBeLessThanOrEqual(100);
    expect(r.score).toBeGreaterThan(90);
  });
});
