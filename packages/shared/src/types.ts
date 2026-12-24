/** API response shapes (DTOs). The API returns exactly these; clients consume them. */
import type {
  CostModel,
  DeliveryKind,
  GoalType,
  Level,
  MatchWeights,
  Mode,
  ModePreference,
  NeedHorizon,
  OutcomeKind,
  PortfolioKind,
  ProviderType,
  Role,
  Schedule,
  SeekerStatus,
  ServiceRuns,
  ServiceType,
  Urgency,
} from './constants';
import type { DeliveryStatus, EnrollmentStatus, OfferStatus, OutcomeStatus, ServiceStatus } from './flows';

export interface IndustryConfig {
  matchWeights?: Partial<MatchWeights>;
  /** C3: extra intake fields rendered at runtime. */
  intakeFields?: { key: string; label: string; type: 'text' | 'number' | 'url' }[];
  enabledServiceTypes: ServiceType[];
  extraApprovalSteps?: string[];
}

export interface Industry {
  id: string;
  name: string;
  status: 'live' | 'pilot' | 'draft';
  config: IndustryConfig;
}

export interface Domain {
  id: string;
  industryId: string;
  name: string;
}

export interface Skill {
  id: string;
  /** null = cross-industry skill (C4) */
  industryId: string | null;
  name: string;
  trend: 'emerging' | 'stable' | 'declining';
  domainIds: string[];
}

export interface RoleProfile {
  id: string;
  industryId: string;
  title: string;
  level: Level;
  requiredSkillIds: string[];
}

export interface Taxonomy {
  industry: Industry;
  domains: Domain[];
  skills: Skill[];
  roleProfiles: RoleProfile[];
}

export interface Profile {
  industryId: string | null;
  headline: string | null;
  location: string | null;
  yearsExperience: number | null;
  currentStatus: SeekerStatus | null;
  providerType: ProviderType | null;
  survivalStory: string | null;
  weeklyHours: number | null;
  /** Donor's company (default for company listings). */
  organisation: string | null;
  verified: boolean;
}

export interface Me {
  id: string;
  email: string;
  name: string | null;
  roles: Role[];
  profile: Profile;
}

export interface ServiceSummary {
  id: string;
  industryId: string;
  serviceType: ServiceType;
  title: string;
  summary: string;
  skillIds: string[];
  level: Level;
  mode: Mode;
  schedule: Schedule;
  duration: string | null;
  location: string | null;
  seats: number | null;
  seatsTaken: number;
  /** ADR-036: accepted people waiting for the next batch or project (not yet placed). */
  queued: number;
  /** ADR-037: resolved (the setting, or the default for the type). */
  runs: ServiceRuns;
  costModel: CostModel;
  budget: string | null;
  status: ServiceStatus;
  providerNames: string[];
  providerRating: number | null;
}

export interface ServiceDetail extends ServiceSummary {
  description: string;
  targetPersona: string | null;
  prerequisites: string | null;
  myEnrollment: { id: string; status: EnrollmentStatus } | null;
}

export interface SeekerNeed {
  id: string;
  industryId: string;
  /** S17: a recipient keeps one active need per horizon. */
  horizon: NeedHorizon;
  goalType: GoalType;
  targetRoleId: string | null;
  targetSkillIds: string[];
  urgency: Urgency;
  preferredMode: ModePreference;
  availability: Schedule[];
  level: Level;
  notes: string | null;
  createdAt: string;
}

export interface Match {
  serviceId: string;
  title: string;
  serviceType: ServiceType;
  score: number;
  reasons: string[];
  /** Which of the recipient's needs this match serves best (S17). */
  horizon?: NeedHorizon;
}

export interface Enrollment {
  id: string;
  serviceId: string;
  serviceTitle: string;
  serviceType: ServiceType;
  seekerId: string;
  seekerName: string | null;
  status: EnrollmentStatus;
  fitScore: number | null;
  adminNote: string | null;
  /** The batch or project this enrollment was finalized into (A19). */
  deliveryId: string | null;
  updatedAt: string;
}

export interface Outcome {
  id: string;
  seekerId: string;
  serviceId: string | null;
  kind: OutcomeKind;
  detail: string | null;
  amount: number | null;
  status: OutcomeStatus;
  createdAt: string;
}

export interface Journey {
  /** Short-term need if any, else long-term (kept for older clients). */
  need: SeekerNeed | null;
  needs: Record<NeedHorizon, SeekerNeed | null>;
  enrollments: Enrollment[];
  outcomes: Outcome[];
}

export interface Offer {
  id: string;
  providerId: string;
  providerName: string | null;
  industryId: string;
  serviceType: ServiceType;
  title: string;
  description: string;
  skillIds: string[];
  capacity: number | null;
  mode: Mode;
  availability: string | null;
  costModel: CostModel;
  costNote: string | null;
  /** Company listings only. */
  company: string | null;
  status: OfferStatus;
  createdAt: string;
  updatedAt: string;
}

export interface PortfolioItem {
  id: string;
  kind: PortfolioKind;
  title: string;
  url: string | null;
  description: string | null;
  createdAt: string;
}

export interface Milestone {
  id: string;
  title: string;
  dueOn: string;
  doneAt: string | null;
}

/** A training batch or a project to execute, with its timeline (A19, FL5). */
export interface Delivery {
  id: string;
  serviceId: string;
  serviceTitle: string;
  serviceType: ServiceType;
  industryId: string;
  kind: DeliveryKind;
  title: string;
  startsOn: string;
  endsOn: string;
  notes: string | null;
  status: DeliveryStatus;
  milestones: Milestone[];
  memberCount: number;
  /** Names are shown to facilitators and the delivering donors only; null for recipients. */
  members: { enrollmentId: string; seekerId: string; name: string | null }[] | null;
  donorNames: string[];
}

export interface OfferComment {
  id: string;
  offerId: string;
  authorId: string;
  authorName: string | null;
  body: string;
  createdAt: string;
}

export interface SeekerTriageRow {
  userId: string;
  name: string | null;
  currentStatus: SeekerStatus | null;
  yearsExperience: number | null;
  goalType: GoalType | null;
  urgency: Urgency | null;
  activeEnrollments: number;
}

export interface MarketplaceStats {
  providers: number;
  seekers: number;
  publishedServices: number;
  verifiedOutcomes: number;
  placements: number;
  industries: number;
  tracks: { id: string; services: number }[];
  /** Published offerings and company listings (flowchart donor boxes). */
  offerings: number;
  listings: number;
  /** Planned or running training batches and projects (A19). */
  batches: number;
  projects: number;
}

export interface ReportSummary {
  /** Count of entities in each state, per v2 flow (FL1-FL5). */
  pipeline: Record<'offer' | 'service' | 'enrollment' | 'outcome' | 'delivery', Record<string, number>>;
  providers: number;
  seekers: number;
  publishedServices: number;
  enrollments: number;
  verifiedOutcomes: number;
  offersAwaitingReview: number;
  /** Accepted enrollments not yet finalized into a batch or project. */
  awaitingFinalize: number;
}
