/** Request validation, shared so web/mobile forms and the API agree exactly. */
import { z } from 'zod';
import {
  GOAL_TYPES,
  LEVELS,
  MODE_PREFERENCES,
  MODES,
  OUTCOME_KINDS,
  PROVIDER_TYPES,
  SCHEDULES,
  SEEKER_STATUSES,
  SELF_SERVE_ROLES,
  SERVICE_TYPES,
  URGENCY,
  COST_MODELS,
  SERVICE_RUNS,
  NEED_HORIZONS,
  PORTFOLIO_KINDS,
} from './constants';

const id = z.string().min(1).max(64);

/** P1/S1 */
export const OtpRequestSchema = z.object({ email: z.email().max(254) });
export const OtpVerifySchema = z.object({
  email: z.email().max(254),
  code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code'),
  /** 'mobile' returns a bearer token; 'web' sets an HttpOnly cookie. */
  client: z.enum(['web', 'mobile']).default('web'),
});

/** T6 (temporary): sample-account sign-in without a code. */
export const DemoLoginSchema = z.object({
  email: z.email().max(254),
  client: z.enum(['web', 'mobile']).default('web'),
});

/** Onboarding: pick name, industry and self-serve roles. */
export const OnboardingSchema = z.object({
  name: z.string().trim().min(2).max(80),
  industryId: id,
  roles: z.array(z.enum(SELF_SERVE_ROLES)).min(1),
});

/** P2/S2 profile fields. */
export const ProfileSchema = z.object({
  /** Personal details: the display name can be corrected here too. */
  name: z.string().trim().min(2).max(80).optional(),
  headline: z.string().trim().max(120).nullable().optional(),
  location: z.string().trim().max(80).nullable().optional(),
  yearsExperience: z.number().int().min(0).max(60).nullable().optional(),
  currentStatus: z.enum(SEEKER_STATUSES).nullable().optional(),
  providerType: z.enum(PROVIDER_TYPES).nullable().optional(),
  survivalStory: z.string().trim().max(2000).nullable().optional(),
  weeklyHours: z.number().int().min(0).max(60).nullable().optional(),
  organisation: z.string().trim().max(120).nullable().optional(),
});

/** S10/S16 portfolio item. */
export const PortfolioItemSchema = z.object({
  kind: z.enum(PORTFOLIO_KINDS),
  title: z.string().trim().min(2).max(120),
  url: z.url().max(500).nullable().optional(),
  description: z.string().trim().max(500).nullable().optional(),
});

/** S2 situation intake. */
export const SeekerNeedSchema = z.object({
  /** S17: short-term or long-term need; saving replaces the active need of the same horizon. */
  horizon: z.enum(NEED_HORIZONS).default('short'),
  goalType: z.enum(GOAL_TYPES),
  targetRoleId: id.nullable().optional(),
  targetSkillIds: z.array(id).max(20).default([]),
  urgency: z.enum(URGENCY),
  preferredMode: z.enum(MODE_PREFERENCES).default('any'),
  availability: z.array(z.enum(SCHEDULES)).min(1),
  level: z.enum(LEVELS).default('intermediate'),
  notes: z.string().trim().max(1000).nullable().optional(),
});

/** P3 offer (draft or update). */
export const OfferSchema = z.object({
  serviceType: z.enum(SERVICE_TYPES),
  title: z.string().trim().min(5).max(120),
  description: z.string().trim().min(20).max(5000),
  skillIds: z.array(id).max(20).default([]),
  capacity: z.number().int().min(1).max(1000).nullable().optional(),
  mode: z.enum(MODES),
  availability: z.string().trim().max(200).nullable().optional(),
  /** P14 offerings: what it costs, and who pays. */
  costModel: z.enum(COST_MODELS).default('free'),
  costNote: z.string().trim().max(120).nullable().optional(),
  /** P15 company listings: the hiring or franchising company. */
  company: z.string().trim().max(120).nullable().optional(),
});

/** P4 co-design thread. */
export const CommentSchema = z.object({ body: z.string().trim().min(1).max(2000) });

/** A3 service builder. */
export const ServiceSchema = z.object({
  industryId: id,
  serviceType: z.enum(SERVICE_TYPES),
  title: z.string().trim().min(5).max(120),
  summary: z.string().trim().min(10).max(280),
  description: z.string().trim().min(20).max(8000),
  targetPersona: z.string().trim().max(200).nullable().optional(),
  prerequisites: z.string().trim().max(500).nullable().optional(),
  skillIds: z.array(id).max(20).default([]),
  level: z.enum(LEVELS),
  mode: z.enum(MODES),
  schedule: z.enum(SCHEDULES),
  duration: z.string().trim().max(80).nullable().optional(),
  location: z.string().trim().max(80).nullable().optional(),
  seats: z.number().int().min(1).max(10000).nullable().optional(),
  costModel: z.enum(COST_MODELS),
  budget: z.string().trim().max(80).nullable().optional(),
  /** ADR-037: omitted = the default for the type. */
  runs: z.enum(SERVICE_RUNS).optional(),
  offerIds: z.array(id).max(10).default([]),
  providerIds: z.array(id).min(1).max(10),
});

/** Any flow transition (FL1-FL8). */
export const TransitionSchema = z.object({
  to: z.string().min(1).max(40),
  note: z.string().trim().max(1000).nullable().optional(),
});

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');

/** A19 timeline step. */
export const MilestoneSchema = z.object({ title: z.string().trim().min(2).max(120), dueOn: isoDate });

/** A19: finalize matched recipients into a training batch or a project. */
export const DeliverySchema = z
  .object({
    serviceId: id,
    title: z.string().trim().min(3).max(120),
    startsOn: isoDate,
    endsOn: isoDate,
    notes: z.string().trim().max(1000).nullable().optional(),
    milestones: z.array(MilestoneSchema).max(20).default([]),
    enrollmentIds: z.array(id).max(200).default([]),
  })
  .refine((d) => d.endsOn >= d.startsOn, { message: 'The end date must be on or after the start date', path: ['endsOn'] });

/** A19: add recipients to an existing batch or project. */
export const DeliveryMembersSchema = z.object({ enrollmentIds: z.array(id).min(1).max(200) });

/** A9 admin recommendation. */
export const RecommendSchema = z.object({
  seekerId: id,
  serviceId: id,
  note: z.string().trim().max(1000).nullable().optional(),
});

/** S13/P10 outcome report. */
export const OutcomeSchema = z.object({
  kind: z.enum(OUTCOME_KINDS),
  serviceId: id.nullable().optional(),
  detail: z.string().trim().max(500).nullable().optional(),
  amount: z.number().min(0).max(1e9).nullable().optional(),
});

export type OtpRequest = z.infer<typeof OtpRequestSchema>;
export type OtpVerify = z.input<typeof OtpVerifySchema>;
export type Onboarding = z.infer<typeof OnboardingSchema>;
export type ProfileInput = z.infer<typeof ProfileSchema>;
export type SeekerNeedInput = z.input<typeof SeekerNeedSchema>;
export type OfferInput = z.input<typeof OfferSchema>;
export type ServiceInput = z.input<typeof ServiceSchema>;
export type TransitionInput = z.infer<typeof TransitionSchema>;
export type RecommendInput = z.infer<typeof RecommendSchema>;
export type OutcomeInput = z.infer<typeof OutcomeSchema>;
export type PortfolioItemInput = z.input<typeof PortfolioItemSchema>;
export type DeliveryInput = z.input<typeof DeliverySchema>;
export type MilestoneInput = z.infer<typeof MilestoneSchema>;
