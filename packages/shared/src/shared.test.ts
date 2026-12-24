import { describe, expect, it } from 'vitest';
import { canTransition, nextStates, DELIVERY_FLOW, ENROLLMENT_FLOW, FLOWS, OFFER_FLOW, SERVICE_FLOW } from './flows';
import { COST_MODELS_BY_FAMILY, LISTING_TYPES, OFFERING_TYPES, SERVICE_TYPES, deliveryKindFor, familyOf } from './constants';
import { DeliverySchema, OfferSchema } from './schemas';
import { passesHardFilters, rankServices, scoreMatch, type MatchSeeker, type MatchService } from './matching';

describe('flows', () => {
  it('every transition references declared states', () => {
    for (const flow of Object.values(FLOWS)) {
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
    // ADR-036: a service stays open; it can be paused, reopened or retired, never put "in delivery".
    expect(canTransition(SERVICE_FLOW, 'enrollment_closed', 'published', 'admin')).toBe(true);
    expect(canTransition(SERVICE_FLOW, 'published', 'archived', 'admin')).toBe(true);
    expect(nextStates(SERVICE_FLOW, 'published', 'provider')).toEqual([]);
    expect(nextStates(SERVICE_FLOW, 'published', 'admin')).not.toContain('in_delivery');
  });

  it('lists next states per actor', () => {
    expect(nextStates(OFFER_FLOW, 'under_review', 'admin').sort()).toEqual(['declined', 'in_design']);
    expect(nextStates(OFFER_FLOW, 'under_review', 'provider')).toEqual([]);
  });
});

describe('flowchart structure (FL5, P14, P15, A19)', () => {
  it('splits every service type into exactly one donor family', () => {
    const all = [...OFFERING_TYPES, ...LISTING_TYPES].sort();
    expect(all).toEqual([...SERVICE_TYPES].sort());
    expect(familyOf('franchise')).toBe('listing');
    expect(familyOf('training')).toBe('offering');
  });

  it('runs offerings as training batches and listings as projects', () => {
    expect(deliveryKindFor('training')).toBe('batch');
    expect(deliveryKindFor('program')).toBe('batch');
    expect(deliveryKindFor('job_opening')).toBe('project');
    expect(deliveryKindFor('franchise')).toBe('project');
  });

  it('keeps offering and listing cost models apart', () => {
    const both = COST_MODELS_BY_FAMILY.offering.filter((c) => COST_MODELS_BY_FAMILY.listing.includes(c));
    expect(both).toEqual([]);
    expect(OfferSchema.parse({ serviceType: 'training', title: 'RAG basics', description: 'Six weekends building a RAG app end to end.', mode: 'online' }).costModel).toBe('free');
  });

  it('lets donors start and finish a batch, and only facilitators cancel it', () => {
    expect(canTransition(DELIVERY_FLOW, 'planned', 'in_progress', 'provider')).toBe(true);
    expect(canTransition(DELIVERY_FLOW, 'planned', 'cancelled', 'provider')).toBe(false);
    expect(canTransition(DELIVERY_FLOW, 'in_progress', 'cancelled', 'admin')).toBe(true);
    expect(nextStates(DELIVERY_FLOW, 'completed', 'admin')).toEqual([]);
  });

  it('refuses a timeline that ends before it starts', () => {
    const r = DeliverySchema.safeParse({ serviceId: 'sv-1', title: 'Batch 1', startsOn: '2026-12-10', endsOn: '2026-12-01' });
    expect(r.success).toBe(false);
  });

  it('accepts a valid timeline and rejects malformed dates', () => {
    const ok = DeliverySchema.safeParse({ serviceId: 'sv-1', title: 'Batch 1', startsOn: '2026-12-01', endsOn: '2026-12-31', milestones: [{ title: 'Kick-off', dueOn: '2026-12-02' }] });
    expect(ok.success).toBe(true);
    expect(DeliverySchema.safeParse({ serviceId: 'sv-1', title: 'Batch 1', startsOn: '1 Dec 2026', endsOn: '2026-12-31' }).success).toBe(false);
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

  it('drops filled listings and mode-incompatible services; a training never fills (ADR-036)', () => {
    const full = { ...base, id: 'full', serviceType: 'job_opening' as const, seats: 10, seatsTaken: 10 };
    const onsite = { ...base, id: 'onsite', mode: 'in_person' as const };
    expect(rankServices(rizwan, [full, onsite])).toEqual([]);
    const busyTraining = { ...base, id: 'busy', seats: 10, seatsTaken: 40 };
    expect(passesHardFilters(rizwan, busyTraining)).toBe(true);
    // ADR-037: a one-time training fills like a listing.
    expect(passesHardFilters(rizwan, { ...busyTraining, runs: 'one_time' })).toBe(false);
  });

  it('boosts income-generating services for urgent seekers', () => {
    const job = scoreMatch(rizwan, { ...base, id: 'job', serviceType: 'job_opening' });
    const workshop = scoreMatch(rizwan, { ...base, id: 'ws', serviceType: 'workshop' });
    expect(job.score).toBeGreaterThan(workshop.score);
    expect(job.reasons).toContain('Brings income soon, matching your urgency');
  });

  it('ranks a franchise first for someone starting a business (S17 business goal)', () => {
    const owner: MatchSeeker = { ...rizwan, goalType: 'business', urgency: 'low' };
    const franchise = { ...base, id: 'fr', serviceType: 'franchise' as const };
    const job = { ...base, id: 'job', serviceType: 'job_opening' as const };
    expect(rankServices(owner, [job, franchise])[0]?.serviceId).toBe('fr');
  });

  it('scores stay within 0-100', () => {
    const r = scoreMatch(rizwan, { ...base, id: 'x', serviceType: 'job_opening', skillIds: rizwan.targetSkillIds, providerRating: 5 });
    expect(r.score).toBeLessThanOrEqual(100);
    expect(r.score).toBeGreaterThan(90);
  });
});
