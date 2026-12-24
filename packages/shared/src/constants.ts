/**
 * Closed vocabularies shared by API, web and mobile.
 * Industry-specific vocabularies (domains, skills, role profiles, enabled
 * service types) are NOT here: they are data in D1 (feature C2).
 */

export const ROLES = ['seeker', 'provider', 'admin', 'super_admin'] as const;
export type Role = (typeof ROLES)[number];
/**
 * What each role is called in the UI (ADR-015; terms from the group's review, ADR-034: formerly Recipient and Donor).
 * Role codes, routes, flow actors and database values keep their original names.
 */
export const ROLE_LABELS: Record<Role, string> = {
  seeker: 'Job seeker',
  provider: 'Opportunity provider',
  admin: 'Facilitator',
  super_admin: 'Super admin',
};
/** Roles a user may pick for themselves during onboarding. */
export const SELF_SERVE_ROLES = ['seeker', 'provider'] as const;

export const SERVICE_TYPES = [
  'training',
  'mentoring',
  'job_opening',
  'freelance_project',
  'career_coaching',
  'mock_interview',
  'workshop',
  'program',
  'franchise',
] as const;
export type ServiceType = (typeof SERVICE_TYPES)[number];

export const SERVICE_TYPE_LABELS: Record<ServiceType, string> = {
  training: 'Training',
  mentoring: 'Mentoring',
  job_opening: 'Job or internship',
  freelance_project: 'Freelance project',
  career_coaching: 'Counselling and career coaching',
  mock_interview: 'Mock interview',
  workshop: 'Workshop',
  program: 'Program',
  franchise: 'Franchise',
};

/**
 * The donor page has two families (flowchart): Offerings (training modules and other
 * help, with a cost) and Company listings (job opportunities, gigs, franchises).
 */
export const OFFERING_TYPES = ['training', 'workshop', 'program', 'mentoring', 'career_coaching', 'mock_interview'] as const satisfies readonly ServiceType[];
export const LISTING_TYPES = ['job_opening', 'freelance_project', 'franchise'] as const satisfies readonly ServiceType[];
export type OfferFamily = 'offering' | 'listing';
export function familyOf(type: ServiceType): OfferFamily {
  return (LISTING_TYPES as readonly ServiceType[]).includes(type) ? 'listing' : 'offering';
}

/**
 * ADR-037: a service runs again and again (recurring: always open, batches one after another, seats = batch size) or
 * once (one_time: seats = total places, applications close when its batch or project starts, and it completes with it).
 */
export const SERVICE_RUNS = ['recurring', 'one_time'] as const;
export type ServiceRuns = (typeof SERVICE_RUNS)[number];
export const SERVICE_RUNS_LABELS: Record<ServiceRuns, string> = { recurring: 'Recurring (runs again and again)', one_time: 'One-time (runs once)' };
export function defaultRuns(type: ServiceType): ServiceRuns {
  return type === 'workshop' || familyOf(type) === 'listing' ? 'one_time' : 'recurring';
}
/** The service's setting, or the default for its type. */
export function runsOf(s: { serviceType: ServiceType; runs?: ServiceRuns | null }): ServiceRuns {
  return s.runs ?? defaultRuns(s.serviceType);
}

/** What facilitators finalize matches into (A19): offerings run as batches, listings as projects. */
export const DELIVERY_KINDS = ['batch', 'project'] as const;
export type DeliveryKind = (typeof DELIVERY_KINDS)[number];
export const DELIVERY_KIND_LABELS: Record<DeliveryKind, string> = { batch: 'Training batch', project: 'Project' };
export const deliveryKindFor = (type: ServiceType): DeliveryKind => (familyOf(type) === 'listing' ? 'project' : 'batch');

/** A recipient keeps one active need per horizon (S17). */
export const NEED_HORIZONS = ['short', 'long'] as const;
export type NeedHorizon = (typeof NEED_HORIZONS)[number];
export const NEED_HORIZON_LABELS: Record<NeedHorizon, string> = { short: 'Short term', long: 'Long term' };

/** Recipient portfolio (S16). */
export const PORTFOLIO_KINDS = ['project', 'certificate', 'work', 'publication', 'link'] as const;
export type PortfolioKind = (typeof PORTFOLIO_KINDS)[number];
export const PORTFOLIO_KIND_LABELS: Record<PortfolioKind, string> = {
  project: 'Project',
  certificate: 'Certificate',
  work: 'Work sample',
  publication: 'Publication',
  link: 'Link',
};

/** Service types that bring income: boosted for urgent seekers (M1). */
export const INCOME_SERVICE_TYPES: readonly ServiceType[] = ['job_opening', 'freelance_project'];

export const GOAL_TYPES = ['job', 'upskill', 'switch', 'freelance', 'business'] as const;
export type GoalType = (typeof GOAL_TYPES)[number];
export const GOAL_TYPE_LABELS: Record<GoalType, string> = {
  job: 'Find a job',
  upskill: 'Upskill in my domain',
  switch: 'Switch domain',
  freelance: 'Find freelance work',
  business: 'Start my own business',
};

export const SEEKER_STATUSES = [
  'laid_off',
  'at_risk',
  'employed_upskilling',
  'freelancing',
  'career_break',
  'fresh_graduate',
] as const;
export type SeekerStatus = (typeof SEEKER_STATUSES)[number];

export const PROVIDER_TYPES = [
  'trainer',
  'mentor',
  'job_provider',
  'freelance_provider',
  'career_coach',
] as const;
export type ProviderType = (typeof PROVIDER_TYPES)[number];

export const URGENCY = ['low', 'medium', 'high'] as const;
export type Urgency = (typeof URGENCY)[number];

export const MODES = ['online', 'in_person', 'hybrid'] as const;
export type Mode = (typeof MODES)[number];
export const MODE_PREFERENCES = [...MODES, 'any'] as const;
export type ModePreference = (typeof MODE_PREFERENCES)[number];

export const SCHEDULES = ['weekdays', 'evenings', 'weekends', 'flexible'] as const;
export type Schedule = (typeof SCHEDULES)[number];

export const LEVELS = ['beginner', 'intermediate', 'advanced'] as const;
export type Level = (typeof LEVELS)[number];

export const COST_MODELS = ['free', 'fee', 'stipend', 'paid_gig', 'salaried', 'investment'] as const;
export type CostModel = (typeof COST_MODELS)[number];
export const COST_MODEL_LABELS: Record<CostModel, string> = {
  free: 'Free',
  fee: 'Fee',
  stipend: 'Stipend',
  paid_gig: 'Paid gig',
  salaried: 'Salaried role',
  investment: 'Franchise investment',
};
/** Cost models that make sense for each donor family. */
export const COST_MODELS_BY_FAMILY: Record<OfferFamily, readonly CostModel[]> = {
  offering: ['free', 'fee', 'stipend'],
  listing: ['salaried', 'paid_gig', 'investment'],
};

export const OUTCOME_KINDS = ['hired', 'gig_completed', 'certified', 'skill_verified'] as const;
export type OutcomeKind = (typeof OUTCOME_KINDS)[number];

/** Default M1 weights. Each industry may override them in industries.config. */
export const DEFAULT_MATCH_WEIGHTS = {
  skillGap: 0.35,
  goalFit: 0.2,
  levelFit: 0.15,
  urgency: 0.1,
  scheduleFit: 0.1,
  providerQuality: 0.1,
} as const;
export type MatchWeights = { [K in keyof typeof DEFAULT_MATCH_WEIGHTS]: number };

export const SESSION_COOKIE = 'bridge_session';

/**
 * Learning tracks shown on the home page (U4). A service belongs to a track when it
 * teaches any of the track's skills. Skill ids are taxonomy data (C2).
 */
export const TRACKS = [
  { id: 'genai', label: 'GenAI apps', blurb: 'LLMs, RAG, agents and prompt engineering', skills: ['genai-llm', 'rag', 'llm-agents', 'llm-orchestration', 'prompt-engineering'] },
  { id: 'ai-quality', label: 'QA guardrails', blurb: 'Evals, guardrails and AI red teaming', skills: ['llm-evaluation', 'guardrails', 'prompt-injection', 'ai-red-teaming'] },
  { id: 'security', label: 'Cybersecurity', blurb: 'AppSec, cloud security and SOC', skills: ['appsec', 'cloud-security', 'siem', 'pen-testing', 'threat-hunting', 'incident-response'] },
  { id: 'embedded', label: 'Embedded & IoT', blurb: 'Embedded C, RTOS, Linux and IoT', skills: ['embedded-c', 'rtos', 'embedded-linux', 'iot-protocols', 'firmware-security'] },
  { id: 'data', label: 'Data & analytics', blurb: 'SQL, Power BI and Python', skills: ['sql', 'power-bi', 'statistics', 'python'] },
  { id: 'test-automation', label: 'Test automation', blurb: 'Playwright, API testing and CI', skills: ['playwright', 'selenium', 'api-testing', 'ci-cd'] },
] as const;
export type TrackId = (typeof TRACKS)[number]['id'];
