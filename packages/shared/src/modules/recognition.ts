/**
 * Recognition module (v3): point rules as data, the ledger, boards and pay-it-forward.
 * Design: ADR-021 (ledger), ADR-025 (rules, awards, boards). Points have no money value.
 *
 * @feature RC1 RC2 RC3
 */

/** RC1 rules. Change a weight here; the ledger keeps what was earned under the old one. */
export const POINT_RULES = {
  helpful_reply: { points: 5, label: 'Reply marked helpful' },
  help_resolved: { points: 10, label: 'Help request resolved' },
  referral_made: { points: 10, label: 'Referral made' },
  referral_hired: { points: 25, label: 'Hired through your referral' },
  service_delivered: { points: 5, label: 'Service delivered' },
} as const;
export type PointRule = keyof typeof POINT_RULES;
export const POINT_RULE_IDS = Object.keys(POINT_RULES) as PointRule[];

export const LEADERBOARD_SIZE = 10;

/** "2026-11" for a date (UTC). */
export function monthOf(date: Date = new Date()): string {
  return date.toISOString().slice(0, 7);
}

/** Valid "YYYY-MM" between 2024-01 and 2099-12. */
export function isMonth(value: string | null | undefined): value is string {
  return !!value && /^(20[2-9][0-9])-(0[1-9]|1[0-2])$/.test(value);
}

// ── DTOs ────────────────────────────────────────────────────────────────────

export interface PointEntry {
  rule: PointRule;
  label: string;
  points: number;
  chapter: { slug: string; name: string } | null;
  /** Where it was earned, for a link: a post, a referral request or a service. */
  link: string | null;
  createdAt: string;
}

/** GET /recognition/me: only ever the caller's own ledger. */
export interface MyRecognition {
  total: number;
  thisMonth: number;
  byRule: Record<PointRule, number>;
  recent: PointEntry[];
  /** RC3: a verified outcome not yet acted on, with the chapters the person belongs to. */
  payItForward: {
    outcomeId: string;
    detail: string | null;
    chapters: { slug: string; name: string }[];
    isDonor: boolean;
    hasWorkplace: boolean;
  } | null;
}

/** RC2: top helpers of one chapter (members and facilitators only). */
export interface PeopleBoard {
  chapter: { slug: string; name: string };
  month: string;
  people: { rank: number; userId: string; name: string; points: number; isMe: boolean }[];
}

/** RC2: public ranking of chapters for a month (aggregates only). */
export interface ChapterBoardRow {
  slug: string;
  name: string;
  verifiedOutcomes: number;
  referralsMade: number;
  helpResolved: number;
  /** Average hours from a help request to its triage; null when none were triaged. */
  avgHoursToTriage: number | null;
}
