/**
 * Lifecycle state machines: the ONE implementation of every flow in Bridge.
 *
 * Source of truth for behaviour is docs/FEATURES.md, section "Flows" (FL1-FL8).
 * The transition tables there and the tables here must match: `pnpm check:trace`
 * fails the build when they drift. Change both in the same commit.
 *
 * This file must stay dependency-free and use only erasable TypeScript syntax,
 * because scripts/check-traceability.mjs imports it directly with Node.
 *
 * Actor codes are internal: provider = Donor, seeker = Recipient, admin = Facilitator
 * in the UI (ROLE_LABELS, ADR-015). v3 adds entity-relative actors (ADR-019), worked out
 * per entity by the API: author = created it; lead = lead or co-lead of its chapter;
 * panel = a member of its chapter's triage panel; referrer = someone a referral request
 * was routed to (while open) or who took it on (from claimed on).
 *
 * @feature FL1 FL2 FL3 FL4 FL5 FL6 FL7 FL8
 */

export type Actor = 'provider' | 'seeker' | 'admin' | 'author' | 'lead' | 'panel' | 'referrer';

export interface Transition<S extends string> {
  from: S;
  to: S;
  actors: readonly Actor[];
}

export interface Flow<S extends string> {
  id: string;
  featureId: string;
  initial: S;
  states: readonly S[];
  transitions: readonly Transition<S>[];
}

/** FL1: a provider's raw offer, curated by an Admin. */
export const OFFER_FLOW = {
  id: 'offer',
  featureId: 'FL1',
  initial: 'draft',
  states: ['draft', 'submitted', 'under_review', 'in_design', 'converted', 'declined'],
  transitions: [
    { from: 'draft', to: 'submitted', actors: ['provider'] },
    { from: 'submitted', to: 'under_review', actors: ['admin'] },
    { from: 'under_review', to: 'in_design', actors: ['admin'] },
    { from: 'under_review', to: 'declined', actors: ['admin'] },
    { from: 'in_design', to: 'converted', actors: ['admin'] },
    { from: 'in_design', to: 'declined', actors: ['admin'] },
  ],
} as const satisfies Flow<string>;

/** FL2: a curated service, from Admin draft to archive. */
export const SERVICE_FLOW = {
  id: 'service',
  featureId: 'FL2',
  initial: 'draft',
  states: [
    'draft',
    'pending_approval',
    'approved',
    'published',
    'enrollment_closed',
    'in_delivery',
    'completed',
    'archived',
  ],
  transitions: [
    { from: 'draft', to: 'pending_approval', actors: ['admin'] },
    { from: 'pending_approval', to: 'draft', actors: ['provider', 'admin'] },
    { from: 'pending_approval', to: 'approved', actors: ['provider'] },
    { from: 'approved', to: 'published', actors: ['admin'] },
    // ADR-036: a published service stays open; batches (FL5) carry in progress / completed. Pause, reopen or retire it.
    { from: 'published', to: 'enrollment_closed', actors: ['admin'] },
    { from: 'enrollment_closed', to: 'published', actors: ['admin'] },
    { from: 'published', to: 'archived', actors: ['admin'] },
    { from: 'enrollment_closed', to: 'archived', actors: ['admin'] },
    // ADR-037: a one-time service completes with its batch or project (moved automatically when that completes).
    { from: 'enrollment_closed', to: 'completed', actors: ['admin', 'provider'] },
    // Services that reached in_delivery before ADR-036 can reopen or finish; nothing new enters it.
    { from: 'in_delivery', to: 'published', actors: ['admin'] },
    { from: 'in_delivery', to: 'completed', actors: ['admin', 'provider'] },
    { from: 'completed', to: 'archived', actors: ['admin'] },
  ],
} as const satisfies Flow<string>;

/** FL3: a seeker's enrollment in (or application to) a service. */
export const ENROLLMENT_FLOW = {
  id: 'enrollment',
  featureId: 'FL3',
  initial: 'applied',
  states: [
    'recommended',
    'applied',
    'accepted',
    'waitlisted',
    'rejected',
    'in_progress',
    'completed',
    'dropped',
  ],
  transitions: [
    { from: 'recommended', to: 'applied', actors: ['seeker'] },
    { from: 'applied', to: 'accepted', actors: ['admin', 'provider'] },
    { from: 'applied', to: 'waitlisted', actors: ['admin'] },
    { from: 'applied', to: 'rejected', actors: ['admin', 'provider'] },
    { from: 'waitlisted', to: 'accepted', actors: ['admin'] },
    { from: 'accepted', to: 'in_progress', actors: ['admin', 'provider'] },
    { from: 'accepted', to: 'dropped', actors: ['seeker', 'admin'] },
    { from: 'in_progress', to: 'completed', actors: ['admin', 'provider'] },
    { from: 'in_progress', to: 'dropped', actors: ['seeker', 'admin'] },
  ],
} as const satisfies Flow<string>;

/** FL4: an outcome reported by a seeker or provider, verified by an Admin. */
export const OUTCOME_FLOW = {
  id: 'outcome',
  featureId: 'FL4',
  initial: 'reported',
  states: ['reported', 'verified', 'rejected'],
  transitions: [
    { from: 'reported', to: 'verified', actors: ['admin'] },
    { from: 'reported', to: 'rejected', actors: ['admin'] },
  ],
} as const satisfies Flow<string>;

/**
 * FL5: a training batch or a project to execute. Facilitators or the provider form it from accepted job seekers
 * waiting for a batch (A19, P16); the provider runs it. Starting it starts its learners, completing it completes
 * them (ADR-036). A service can run many batches, one after another.
 */
export const DELIVERY_FLOW = {
  id: 'delivery',
  featureId: 'FL5',
  initial: 'planned',
  states: ['planned', 'in_progress', 'completed', 'cancelled'],
  transitions: [
    { from: 'planned', to: 'in_progress', actors: ['admin', 'provider'] },
    { from: 'planned', to: 'cancelled', actors: ['admin'] },
    { from: 'in_progress', to: 'completed', actors: ['admin', 'provider'] },
    { from: 'in_progress', to: 'cancelled', actors: ['admin'] },
  ],
} as const satisfies Flow<string>;

/**
 * FL6: a chapter (v3, CH4). A member proposes it; a facilitator approves it, and the
 * proposer becomes its lead. Leads may pause their chapter; only facilitators reopen or archive.
 */
export const CHAPTER_FLOW = {
  id: 'chapter',
  featureId: 'FL6',
  initial: 'proposed',
  states: ['proposed', 'active', 'declined', 'withdrawn', 'paused', 'archived'],
  transitions: [
    { from: 'proposed', to: 'active', actors: ['admin'] },
    { from: 'proposed', to: 'declined', actors: ['admin'] },
    { from: 'proposed', to: 'withdrawn', actors: ['author'] },
    { from: 'active', to: 'paused', actors: ['admin', 'lead'] },
    { from: 'paused', to: 'active', actors: ['admin'] },
    { from: 'active', to: 'archived', actors: ['admin'] },
    { from: 'paused', to: 'archived', actors: ['admin'] },
  ],
} as const satisfies Flow<string>;

/**
 * FL7: a referral request (v3, RF2-RF5, ADR-024). Routed people take it on (claim) or let it go;
 * the referrer refers; author and referrer record interviews; `hired` creates an FL4 outcome.
 */
export const REFERRAL_FLOW = {
  id: 'referral',
  featureId: 'FL7',
  initial: 'open',
  states: ['open', 'claimed', 'referred', 'interviewing', 'hired', 'not_selected', 'closed'],
  transitions: [
    { from: 'open', to: 'claimed', actors: ['referrer'] },
    { from: 'open', to: 'closed', actors: ['author', 'lead'] },
    { from: 'claimed', to: 'open', actors: ['referrer'] },
    { from: 'claimed', to: 'referred', actors: ['referrer'] },
    { from: 'claimed', to: 'closed', actors: ['author'] },
    { from: 'referred', to: 'interviewing', actors: ['author', 'referrer'] },
    { from: 'referred', to: 'not_selected', actors: ['author', 'referrer'] },
    { from: 'interviewing', to: 'hired', actors: ['author'] },
    { from: 'interviewing', to: 'not_selected', actors: ['author', 'referrer'] },
  ],
} as const satisfies Flow<string>;

/**
 * FL8: a help request (v3, CH8): a forum post of kind `help`. The triage panel (or a lead)
 * tags the problem and assigns a lead or co-lead; the move to `triaged` carries that data, so
 * it goes through POST /api/posts/:id/triage rather than the generic transition endpoint.
 * The author resolves it (and may reopen); author, leads and facilitators may close it.
 */
export const HELP_FLOW = {
  id: 'help',
  featureId: 'FL8',
  initial: 'open',
  states: ['open', 'triaged', 'resolved', 'closed'],
  transitions: [
    { from: 'open', to: 'triaged', actors: ['lead', 'panel', 'admin'] },
    { from: 'open', to: 'resolved', actors: ['author'] },
    { from: 'open', to: 'closed', actors: ['author', 'lead', 'admin'] },
    { from: 'triaged', to: 'resolved', actors: ['author', 'lead'] },
    { from: 'triaged', to: 'closed', actors: ['author', 'lead', 'admin'] },
    { from: 'resolved', to: 'open', actors: ['author'] },
  ],
} as const satisfies Flow<string>;

export const FLOWS = {
  offer: OFFER_FLOW,
  service: SERVICE_FLOW,
  enrollment: ENROLLMENT_FLOW,
  outcome: OUTCOME_FLOW,
  delivery: DELIVERY_FLOW,
  chapter: CHAPTER_FLOW,
  referral: REFERRAL_FLOW,
  help: HELP_FLOW,
} as const;

export type FlowId = keyof typeof FLOWS;
export type OfferStatus = (typeof OFFER_FLOW.states)[number];
export type ServiceStatus = (typeof SERVICE_FLOW.states)[number];
export type EnrollmentStatus = (typeof ENROLLMENT_FLOW.states)[number];
export type OutcomeStatus = (typeof OUTCOME_FLOW.states)[number];
export type DeliveryStatus = (typeof DELIVERY_FLOW.states)[number];
export type ChapterStatus = (typeof CHAPTER_FLOW.states)[number];
export type ReferralStatus = (typeof REFERRAL_FLOW.states)[number];
export type HelpStatus = (typeof HELP_FLOW.states)[number];

/** True when `actor` may move an entity of this flow from `from` to `to`. */
export function canTransition(
  flow: Flow<string>,
  from: string,
  to: string,
  actor: Actor,
): boolean {
  return flow.transitions.some(
    (t) => t.from === from && t.to === to && t.actors.includes(actor),
  );
}

/** States `actor` can move to from `from`; drives which buttons the UIs show. */
export function nextStates(flow: Flow<string>, from: string, actor: Actor): string[] {
  return flow.transitions
    .filter((t) => t.from === from && t.actors.includes(actor))
    .map((t) => t.to);
}

/** Human label for a state key: "pending_approval" -> "Pending approval". */
export function stateLabel(state: string): string {
  const s = state.replace(/_/g, ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}
