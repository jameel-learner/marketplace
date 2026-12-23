/**
 * Help assistant (v3 module `help`, HL1-HL6; ADR-030, ADR-031): a knowledge base generated from the docs and code,
 * guided questions answered without AI, live sample-data examples, and free-text answers.
 *
 * @feature HL1 HL3 HL4 HL5
 */
import { z } from 'zod';

export const HELP_LIMITS = {
  questionMin: 3,
  questionMax: 300,
  /** Free-text AI answers per person per day. */
  perUserDay: 20,
  perVisitorDay: 10,
  /** Default global AI answers per day (HELP_DAILY_LIMIT overrides). */
  globalDay: 300,
  /** Topics sent to the model as context. */
  contextTopics: 6,
} as const;

export type HelpTopicKind = 'overview' | 'journey' | 'area' | 'feature' | 'flow' | 'state' | 'showcase';
export type ShowcaseKind = 'chapters' | 'posts' | 'help' | 'services' | 'referrals' | 'playbook' | 'recognition';

export interface HelpTopic {
  id: string;
  kind: HelpTopicKind;
  title: string;
  /** Plain-language text; lines starting with "- " are list items. */
  text: string;
  children: string[];
  /** `sample`: the link opens a sample record (hidden from live pages when SAMPLE_DATA is "help-only"). */
  links: { label: string; to: string; sample?: boolean }[];
  /** Guided questions this topic answers. */
  questions: string[];
  keywords: string[];
  /** Feature status for feature topics: Built, Partial or Planned. */
  status?: string;
  featureId?: string;
  /** For showcase topics: which sample data to show. */
  showcase?: ShowcaseKind;
}

/** GET /help/index */
export interface HelpIndex {
  version: string;
  root: string;
  starters: { q: string; topic: string }[];
  topics: Record<string, HelpTopic>;
  /** Free-text answers are available (a key is configured). */
  aiEnabled: boolean;
}

export interface ShowcaseItem {
  title: string;
  subtitle: string | null;
  text: string | null;
  link: string | null;
}

export const AskSchema = z.object({ question: z.string().trim().min(HELP_LIMITS.questionMin).max(HELP_LIMITS.questionMax) });
export type AskInput = z.input<typeof AskSchema>;

/** POST /help/ask */
export interface HelpAnswer {
  /** Plain text; `[#topic-id]` marks a cited topic, which the drawer turns into a link. */
  answer: string;
  topics: { id: string; title: string }[];
  /** ai = generated now; cache = generated earlier; keywords = no AI (no key, over the limit, or failed). */
  source: 'ai' | 'cache' | 'keywords';
  /** AI answers left today for this person; null when AI is off. */
  remainingToday: number | null;
}
