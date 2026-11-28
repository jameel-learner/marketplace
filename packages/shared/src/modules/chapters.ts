/**
 * Chapters module (v3): domain communities with leads, membership and core principles.
 * Schemas are shared so the web form, the mobile form and the API agree exactly.
 * The chapter lifecycle is FL6 in ../flows.ts (flows stay in one file, ADR-006).
 *
 * @feature CH1 CH2 CH3 CH4 CH5
 */
import { z } from 'zod';
import type { ServiceSummary } from '../types';

/** Roles inside a chapter. They live on the membership, never in user_roles (ADR-016, ADR-018). */
export const CHAPTER_ROLES = ['lead', 'co_lead', 'panel', 'member'] as const;
export type ChapterRole = (typeof CHAPTER_ROLES)[number];
export const CHAPTER_ROLE_LABELS: Record<ChapterRole, string> = {
  lead: 'Chapter lead',
  co_lead: 'Co-lead',
  panel: 'Triage panel',
  member: 'Member',
};
/** Roles a lead may give; only facilitators appoint a lead. */
export const LEAD_ASSIGNABLE_ROLES = ['co_lead', 'panel', 'member'] as const satisfies readonly ChapterRole[];
/** Roles shown publicly as the chapter's "who to go to" matrix (CH3). */
export const TEAM_ROLES = ['lead', 'co_lead', 'panel'] as const satisfies readonly ChapterRole[];

/** Path words under /api/chapters that can never be a chapter slug. */
export const RESERVED_CHAPTER_SLUGS = ['mine', 'principles', 'proposals', 'review', 'auto-join', 'posts', 'service-tags', 'suspensions', 'digest'] as const;

/** "Embedded & IoT" -> "embedded-iot". */
export function chapterSlug(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

const id = z.string().min(1).max(64);
const principlesVersion = z.number().int().min(1);

/** CH4: propose a new chapter; the proposer becomes its lead when a facilitator approves (FL6). */
export const ChapterProposalSchema = z.object({
  name: z.string().trim().min(3).max(60),
  description: z.string().trim().min(10).max(600),
  /** null = cross-industry chapter (like cross-industry skills, C4). */
  industryId: id.nullable().default(null),
  parentId: id.nullable().default(null),
  domainIds: z.array(id).max(6).default([]),
  /** Why the proposer will lead it, and who it serves. */
  reason: z.string().trim().min(10).max(1000),
  /** CH5: the proposer accepts the current principles. */
  acceptPrinciplesVersion: principlesVersion,
});
export type ChapterProposalInput = z.input<typeof ChapterProposalSchema>;

/** CH2 / CH5: join; the first join must carry the current principles version. */
export const JoinChapterSchema = z.object({ acceptPrinciplesVersion: principlesVersion.optional() });
export type JoinChapterInput = z.input<typeof JoinChapterSchema>;

/** CH2: after onboarding, join the chapters mapped to the person's domain (or the industry's top chapter). */
export const AutoJoinSchema = z.object({
  industryId: id,
  domainId: id.nullable().default(null),
  acceptPrinciplesVersion: principlesVersion,
});
export type AutoJoinInput = z.input<typeof AutoJoinSchema>;

/** CH3: a lead or facilitator sets a member's role and focus ("HR", "Freshers"). */
export const ChapterMemberUpdateSchema = z.object({
  role: z.enum(CHAPTER_ROLES),
  focus: z.string().trim().max(60).nullable().default(null),
});
export type ChapterMemberUpdateInput = z.input<typeof ChapterMemberUpdateSchema>;

/** CH3: lead contact. Members always see it; the public only when `isPublic` (ADR-020). */
export const ChapterContactSchema = z.object({
  email: z.email().max(254).nullable().default(null),
  whatsapp: z
    .string()
    .trim()
    .regex(/^\+?[0-9][0-9 ]{7,17}$/, 'Use digits, spaces and an optional leading +')
    .nullable()
    .default(null),
  isPublic: z.boolean().default(false),
});
export type ChapterContactInput = z.input<typeof ChapterContactSchema>;

/** CH10: the chapters a service is listed in (replaces the whole set). */
export const ServiceChapterTagsSchema = z.object({ chapterIds: z.array(id).max(20) });
export type ServiceChapterTagsInput = z.input<typeof ServiceChapterTagsSchema>;

// ── DTOs ────────────────────────────────────────────────────────────────────

export interface ChapterPerson {
  userId: string;
  name: string;
  role: ChapterRole;
  focus: string | null;
}

export interface ChapterSummary {
  id: string;
  slug: string;
  name: string;
  description: string;
  industryId: string | null;
  parentId: string | null;
  /** FL6 state. */
  status: string;
  memberCount: number;
  leads: ChapterPerson[];
  /** The caller's role, or null when not a member (or signed out). */
  myRole: ChapterRole | null;
}

export interface ChapterDetail extends ChapterSummary {
  parent: { slug: string; name: string } | null;
  children: ChapterSummary[];
  /** Lead contact: members always, the public only if the lead opted in; null otherwise. */
  contact: { email: string | null; whatsapp: string | null } | null;
  contactPublic: boolean;
  domainIds: string[];
  /** Published services listed in this chapter (CH10). */
  services: ServiceSummary[];
  /** Leads, co-leads and panel: the public "who to go to" matrix (CH3). */
  team: ChapterPerson[];
  /** Every active member: only for the chapter's leads and facilitators. */
  members: ChapterPerson[] | null;
  /** Caller may manage roles and contact (lead, co-lead or facilitator). */
  canManage: boolean;
  /** Caller may approve or decline (facilitator for this chapter). */
  canReview: boolean;
  /** Caller proposed this chapter (FL6 `author`). */
  isProposer: boolean;
  /** CH6 forum access for the caller (ADR-022: members-only). */
  forum: {
    postCount: number;
    canRead: boolean;
    canPost: boolean;
    canModerate: boolean;
    /** Lead, co-lead, panel or facilitator: sees the help desk and dashboard (CH8, CH11). */
    isTeam: boolean;
    /** CH13: facilitator of this chapter, so may suspend members from its forum (ADR-026). */
    canSuspend: boolean;
    /** CH13: the caller's own active suspension covering this chapter, if any. */
    mySuspension: { reason: string; endsAt: string | null; allChapters: boolean } | null;
    /** Open reports waiting for the chapter's moderators; null for everyone else. */
    openReports: number | null;
  };
  proposal: { by: string; note: string | null; createdAt: string } | null;
}

/** CH10: GET /chapters/service-tags/:serviceId. */
export interface ServiceChapters {
  serviceId: string;
  /** Chapters the service is listed in (active or paused). */
  chapters: { id: string; slug: string; name: string }[];
  /** Chapters a facilitator may choose from (its industry's and cross-industry, active); null unless canEdit. */
  options: { id: string; slug: string; name: string; industryId: string | null }[] | null;
  /** Caller is a facilitator of the service's industry. */
  canEdit: boolean;
}

export interface Principles {
  version: number;
  title: string;
  body: string;
  publishedAt: string;
  /** Latest version the caller accepted; null when never (or signed out). */
  acceptedVersion: number | null;
}
