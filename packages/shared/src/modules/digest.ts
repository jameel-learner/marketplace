/**
 * Weekly lead digest (part of the chapters module, CH11; ADR-029): what needs a chapter lead this week.
 *
 * @feature CH11
 */
import { z } from 'zod';

export const DIGEST_LIMITS = {
  /** Digests per scheduled run (free plan: 50 outgoing connections per run, one per email plus D1 calls). */
  perRun: 10,
  /** Titles listed per section. */
  titles: 3,
  /** Minutes between "email me a test" sends. */
  testEveryMinutes: 10,
} as const;

/** Monday (UTC) of the week a date falls in, as YYYY-MM-DD: the digest's idempotency key. */
export function digestWeek(date: Date = new Date()): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = d.getUTCDay() || 7; // Sunday = 7
  d.setUTCDate(d.getUTCDate() - (day - 1));
  return d.toISOString().slice(0, 10);
}

export const DigestPrefSchema = z.object({ enabled: z.boolean() });
export type DigestPrefInput = z.input<typeof DigestPrefSchema>;

export interface DigestChapter {
  slug: string;
  name: string;
  newMembers: number;
  helpWaiting: number;
  helpAssignedToMe: { id: string; title: string }[];
  helpResolved: number;
  unanswered: number;
  unansweredOldest: { id: string; title: string }[];
  /** Open reports (leads and co-leads moderate, so always shown to them). */
  openReports: number;
  /** Referral requests needing a connector; null when referrals are off. */
  needsConnector: number | null;
}

export interface DigestPreview {
  week: string;
  chapters: DigestChapter[];
  /** Nothing new in any chapter: no email is sent. */
  isEmpty: boolean;
  subject: string;
  text: string;
}

/** GET /chapters/digest */
export interface DigestSettings {
  /** Leads or co-leads of an active chapter get the digest. */
  isLead: boolean;
  enabled: boolean;
  lastSentAt: string | null;
  preview: DigestPreview | null;
}
