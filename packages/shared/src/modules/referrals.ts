/**
 * Referrals module (v3): private workplaces, referral requests routed to people at the
 * company, one-time invite links, and FL7 (../flows.ts). Design: ADR-024; privacy: ADR-020.
 *
 * @feature RF1 RF2 RF3 RF4 RF5 RF6
 */
import { z } from 'zod';
import type { Actor, ReferralStatus } from '../flows';
import type { PortfolioItem } from '../types';

/** Limits (ADR-024). The API enforces them; the UI shows them. */
export const REFERRAL_LIMITS = {
  activePerPerson: 5,
  newPerDay: 3,
  invitesPerDay: 10,
  inviteDays: 14,
  maxEmployeeRoutes: 20,
  maxLeadRoutes: 5,
  /** RF6: suggestions shown, and asks per lead per day. */
  suggestions: 10,
  asksPerDay: 20,
} as const;

/** Why a request reached someone (RF3, RF4). */
export const ROUTE_REASONS = ['employee', 'lead', 'forwarded', 'invited', 'volunteer'] as const;
export type RouteReason = (typeof ROUTE_REASONS)[number];
export const ROUTE_REASON_LABELS: Record<RouteReason, string> = {
  employee: 'You work at this company',
  lead: 'You lead a chapter the requester belongs to',
  forwarded: 'A colleague forwarded it to you',
  invited: 'A chapter lead asked you to help',
  volunteer: 'You offered to help from the chapter forum',
};

const LEGAL_SUFFIXES = /\b(private|pvt|limited|ltd|llc|llp|inc|incorporated|corp|corporation|co|company|plc|gmbh)\b/g;

/** "Acme Pvt. Ltd." and "ACME" match the same company (RF1). */
export function companyKey(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(LEGAL_SUFFIXES, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const companyName = z.string().trim().min(2).max(80).refine((v) => companyKey(v).length >= 2, 'Enter the company name');

/** RF1: set or clear (companyName null) my workplace. */
export const WorkplaceSchema = z.object({
  companyName: companyName.nullable(),
  department: z.string().trim().max(80).nullable().default(null),
  acceptsRequests: z.boolean().default(true),
});
export type WorkplaceInput = z.input<typeof WorkplaceSchema>;

/** RF2: ask for a referral. */
export const ReferralRequestSchema = z.object({
  companyName,
  roleTitle: z.string().trim().min(2).max(100),
  jobUrl: z.url().max(500).nullable().default(null),
  note: z.string().trim().min(20).max(1500),
  /** A chapter the requester belongs to: its leads are routed and it can carry a forum post. */
  chapterId: z.string().min(1).max(64).nullable().default(null),
  postInChapter: z.boolean().default(false),
  /** Consent: the people it reaches see my headline and portfolio (S16). Required. */
  shareProfile: z.literal(true, { error: 'Please agree to share your profile with the people it reaches' }),
});
export type ReferralRequestInput = z.input<typeof ReferralRequestSchema>;

export const AcceptInviteSchema = z.object({ acceptPrinciplesVersion: z.number().int().min(1).optional() });

/** RF6: a chapter lead asks a suggested member to help (ADR-028). */
export const AskReferrerSchema = z.object({ userId: z.string().min(1).max(64) });
export type AskReferrerInput = z.input<typeof AskReferrerSchema>;
export type AcceptInviteInput = z.input<typeof AcceptInviteSchema>;

// ── DTOs ────────────────────────────────────────────────────────────────────

/** RF1: my own workplace (never anyone else's). */
export interface Workplace {
  company: { id: string; name: string };
  department: string | null;
  acceptsRequests: boolean;
  updatedAt: string;
}

export interface ReferralRequest {
  id: string;
  status: ReferralStatus;
  company: { id: string; name: string };
  roleTitle: string;
  jobUrl: string | null;
  note: string;
  chapter: { id: string; slug: string; name: string } | null;
  postId: string | null;
  createdAt: string;
  updatedAt: string;
  /** For the people it reached (when shared) and the requester: who is asking. */
  requester: {
    userId: string;
    name: string;
    headline: string | null;
    yearsExperience: number | null;
    portfolio: PortfolioItem[];
  };
  /** Who took it on; shown to the requester, the referrer and the chapter's leads. */
  referrer: { userId: string; name: string } | null;
  /** How many people it reached (never who): requester and chapter leads only. */
  reach: { employees: number; leads: number; forwarded: number; declined: number } | null;
  /** The caller's own route, if it reached them. */
  myRoute: { reason: RouteReason; response: 'declined' | null; seenAt: string | null } | null;
  /** FL7 actors the caller is; the UI asks nextStates() with them. */
  myActors: Actor[];
  /** Caller may create an invite link (routed and not declined, referrer, or chapter lead). */
  canInvite: boolean;
  outcomeId: string | null;
}

/** GET /referrals/invites/:token: what the link is for, before accepting. */
export interface InvitePreview {
  company: string;
  roleTitle: string;
  chapter: { slug: string; name: string } | null;
  invitedBy: string;
  expiresAt: string;
  /** False when used, expired or the request is no longer open. */
  usable: boolean;
}

/** RF6: a member the request's chapter leads might ask, with plain reasons (never a workplace; ADR-028). */
export interface SuggestedReferrer {
  userId: string;
  name: string;
  headline: string | null;
  score: number;
  reasons: string[];
}
