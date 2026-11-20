/** API response shapes (DTOs). The API returns exactly these; clients consume them. */
import type {
  CostModel,
  GoalType,
  Level,
  MatchWeights,
  Mode,
  ModePreference,
  OutcomeKind,
  ProviderType,
  Role,
  Schedule,
  SeekerStatus,
  ServiceType,
  Urgency,
} from './constants';
import type { EnrollmentStatus, OfferStatus, OutcomeStatus, ServiceStatus } from './flows';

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
  need: SeekerNeed | null;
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
  status: OfferStatus;
  createdAt: string;
  updatedAt: string;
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
}

export interface ReportSummary {
  /** Count of entities in each state, per flow (FL1-FL4). */
  pipeline: Record<'offer' | 'service' | 'enrollment' | 'outcome', Record<string, number>>;
  providers: number;
  seekers: number;
  publishedServices: number;
  enrollments: number;
  verifiedOutcomes: number;
  offersAwaitingReview: number;
}
