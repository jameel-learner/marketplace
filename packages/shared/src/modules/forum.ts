/**
 * Chapter forum (part of the chapters module): posts, replies, anonymity, suggested services
 * and reports. Design and limits: ADR-022; anonymity rules: ADR-020. Help requests (`help` posts)
 * follow FL8 with triage and a lead dashboard (ADR-023).
 *
 * @feature CH6 CH7 CH8 CH9 CH11 CH13
 */
import { z } from 'zod';
import type { Actor, HelpStatus } from '../flows';
import type { ServiceSummary } from '../types';
import type { ChapterRole } from './chapters';

/** CH6 post kinds. `help` gets its triage flow (FL8) in V3.4; `promotion` is labelled and rate-limited. */
export const POST_KINDS = ['discussion', 'help', 'referral', 'story', 'promotion'] as const;
export type PostKind = (typeof POST_KINDS)[number];
export const POST_KIND_LABELS: Record<PostKind, string> = {
  discussion: 'Discussion',
  help: 'Help request',
  referral: 'Referral request',
  story: 'Story',
  promotion: 'Promotion',
};
export const POST_KIND_HINTS: Record<PostKind, string> = {
  discussion: 'Ask or share anything about the domain.',
  help: 'Stuck in your job search or career? Describe where you are; the chapter team will pick it up.',
  referral: 'Looking for a referral at a company? Say the company, role and why you fit.',
  story: 'Share a win or a lesson, so others can learn from it.',
  promotion: 'Offering a paid course or service? State the price honestly. Limited to one a week.',
};

/** CH8: what triage finds is really holding the person back. */
export const PROBLEM_TYPES = ['motivation', 'job_search', 'skill_gap', 'outdated_skills', 'other'] as const;
export type ProblemType = (typeof PROBLEM_TYPES)[number];
export const PROBLEM_TYPE_LABELS: Record<ProblemType, string> = {
  motivation: 'Motivation and confidence',
  job_search: 'Job-search approach',
  skill_gap: 'Skill gap',
  outdated_skills: 'Outdated skills',
  other: 'Something else',
};

/** CH8 / FL8 `open -> triaged` (or a re-assignment while triaged): POST /posts/:id/triage. */
export const TriageSchema = z.object({
  problemType: z.enum(PROBLEM_TYPES),
  /** A lead or co-lead of the chapter. */
  assigneeId: z.string().min(1).max(64),
  note: z.string().trim().max(500).nullable().default(null),
  /** CH12: point the request at a step of the chapter's playbook (ADR-027). */
  playbookStepId: z.string().min(1).max(40).nullable().default(null),
});
export type TriageInput = z.input<typeof TriageSchema>;

/** CH13 report reasons. */
export const REPORT_REASONS = ['spam', 'exploitation', 'harassment', 'privacy', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  spam: 'Spam or off-topic',
  exploitation: 'Exploitation or a misleading offer',
  harassment: 'Harassment or abuse',
  privacy: 'Shares someone’s private details',
  other: 'Something else',
};

/** Moderator actions on a post or reply (ADR-022: moderation is not a flow). */
export const MODERATION_ACTIONS = ['hide', 'restore', 'dismiss'] as const;
export type ModerationAction = (typeof MODERATION_ACTIONS)[number];

/** Limits (ADR-022). The API enforces them; the UI shows them. */
export const FORUM_LIMITS = {
  pageSize: 20,
  maxPageSize: 50,
  maxReplies: 200,
  postsPerDay: 10,
  repliesPerDay: 60,
  reportsPerDay: 30,
  promotionEveryDays: 7,
} as const;

const principlesVersion = z.number().int().min(1).optional();

export const NewPostSchema = z.object({
  kind: z.enum(POST_KINDS),
  title: z.string().trim().min(5).max(140),
  body: z.string().trim().min(10).max(5000),
  anonymous: z.boolean().default(false),
  /** CH5: needed only when the caller has not accepted the current principles version. */
  acceptPrinciplesVersion: principlesVersion,
});
export type NewPostInput = z.input<typeof NewPostSchema>;

export const NewReplySchema = z.object({
  body: z.string().trim().min(2).max(3000),
  anonymous: z.boolean().default(false),
  /** CH9: a published service the reader can apply to. */
  serviceId: z.string().min(1).max(64).nullable().default(null),
  acceptPrinciplesVersion: principlesVersion,
});
export type NewReplyInput = z.input<typeof NewReplySchema>;

export const ReportSchema = z.object({
  reason: z.enum(REPORT_REASONS),
  note: z.string().trim().max(500).nullable().default(null),
});
export type ReportInput = z.input<typeof ReportSchema>;

export const ModerateSchema = z.object({ action: z.enum(MODERATION_ACTIONS) });

/** CH13 (ADR-026): a facilitator stops a member from writing in this chapter's forum, or in all chapters. */
export const SuspendSchema = z.object({
  userId: z.string().min(1).max(64),
  reason: z.enum(REPORT_REASONS),
  note: z.string().trim().max(500).nullable().default(null),
  /** 1-365 days; null = until a facilitator lifts it. */
  days: z.number().int().min(1).max(365).nullable().default(null),
  /** All chapters at once (needs an all-industry facilitator). */
  allChapters: z.boolean().default(false),
  /** Also hide their visible posts and replies in that scope (spam clean-up). */
  hideContent: z.boolean().default(false),
});
export type SuspendInput = z.input<typeof SuspendSchema>;
export type ModerateInput = z.input<typeof ModerateSchema>;

// ── Cursor (feed ordered by last_activity_at DESC, id DESC) ─────────────────

export function encodeCursor(lastActivityAt: string, id: string): string {
  return btoa(JSON.stringify([lastActivityAt, id])).replace(/=+$/, '');
}

export function decodeCursor(cursor: string | null | undefined): [string, string] | null {
  if (!cursor) return null;
  try {
    const v = JSON.parse(atob(cursor)) as unknown;
    if (Array.isArray(v) && v.length === 2 && typeof v[0] === 'string' && typeof v[1] === 'string') return [v[0], v[1]];
  } catch {
    // fall through
  }
  return null;
}

// ── DTOs ────────────────────────────────────────────────────────────────────

export const ANONYMOUS_NAME = 'Anonymous member';

/**
 * Who wrote it. For an anonymous item seen by someone outside ADR-020's circle, `userId` is
 * null and `name` is "Anonymous member". `revealed` means the item is anonymous but the
 * caller may see who wrote it (author, chapter team or facilitator).
 */
export interface ForumAuthor {
  userId: string | null;
  name: string;
  /** Chapter role at the time of reading; null when anonymous-and-hidden or not a member. */
  chapterRole: ChapterRole | null;
  isMe: boolean;
  revealed: boolean;
}

interface Moderation {
  /** Hidden by a moderator: only moderators and the author still see it. */
  hidden: boolean;
  /** Open reports; null unless the caller moderates this chapter. */
  openReports: number | null;
  /** The caller reported it already. */
  reportedByMe: boolean;
}

/** FL8 details of a help request (null on other kinds). */
export interface HelpInfo {
  status: HelpStatus;
  problemType: ProblemType | null;
  assignee: { userId: string; name: string } | null;
  triagedAt: string | null;
  /** CH12: the playbook step triage pointed to (number is its position, from 1), if it still exists. */
  playbookStep: { id: string; title: string; number: number } | null;
  /** FL8 actors the caller is for this request; the UI asks nextStates() with them. */
  myActors: Actor[];
}

export interface PostSummary extends Moderation {
  id: string;
  chapter: { id: string; slug: string; name: string };
  kind: PostKind;
  title: string;
  /** First 240 characters of the body. */
  excerpt: string;
  anonymous: boolean;
  author: ForumAuthor;
  replyCount: number;
  lastActivityAt: string;
  createdAt: string;
  help: HelpInfo | null;
}

export interface ForumReply extends Moderation {
  id: string;
  body: string;
  anonymous: boolean;
  author: ForumAuthor;
  createdAt: string;
  /** CH9: suggested service, if still published. */
  service: ServiceSummary | null;
  /** The caller's enrolment status on that service (FL3), or null. */
  myEnrollmentStatus: string | null;
  /** Marked helpful by the post's author (RC1 awards points when recognition is on). */
  helpful: boolean;
}

export interface PostDetail extends PostSummary {
  body: string;
  replies: ForumReply[];
  /** Caller may reply (member or facilitator, chapter active). */
  canReply: boolean;
  /** Caller may hide, restore and dismiss reports (lead, co-lead, facilitator). */
  canModerate: boolean;
  /** Caller wrote the post, so may mark other people's replies helpful. */
  canMarkHelpful: boolean;
  /** CH13: facilitator of the chapter, so may suspend authors (ADR-026). */
  canSuspend: boolean;
  /** CH13: the caller is suspended from writing here. */
  suspended: boolean;
}

export interface PostPage {
  posts: PostSummary[];
  nextCursor: string | null;
}

/** GET /chapters/:slug/reports: the moderators' queue. */
export interface ReportedItem {
  entityType: 'post' | 'reply';
  entityId: string;
  postId: string;
  postTitle: string;
  excerpt: string;
  hidden: boolean;
  reasons: ReportReason[];
  notes: string[];
  reportCount: number;
  firstReportedAt: string;
}

/** CH11: GET /chapters/:slug/dashboard, for the chapter team (lead, co-leads, panel) and facilitators. */
export interface ChapterDashboard {
  memberCount: number;
  newMembers7d: number;
  help: {
    byStatus: Record<HelpStatus, number>;
    /** Open and triaged requests by problem type; `untriaged` = still open. */
    activeByProblem: Record<ProblemType | 'untriaged', number>;
  };
  /** Open and triaged help requests, oldest first (max 50). */
  queue: PostSummary[];
  /** Triaged requests assigned to the caller. */
  assignedToMe: PostSummary[];
  /** Visible posts with no reply yet, oldest first (max 10). */
  unanswered: PostSummary[];
}

/** CH13: an active forum suspension, as facilitators see it (ADR-026). */
export interface ForumSuspension {
  id: string;
  user: { userId: string; name: string };
  /** null = all chapters. */
  chapter: { slug: string; name: string } | null;
  reason: ReportReason;
  note: string | null;
  /** null = until lifted. */
  endsAt: string | null;
  createdBy: string;
  createdAt: string;
}
