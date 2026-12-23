/**
 * Job-search playbook (part of the chapters module, CH12; ADR-027): ordered guidance per chapter,
 * written by its team, with a default until they do. Steps keep stable ids so help requests can link to one.
 *
 * @feature CH12
 */
import { z } from 'zod';
import type { ServiceSummary } from '../types';

export const PLAYBOOK_LIMITS = { maxSteps: 12, titleMax: 80, bodyMax: 1500 } as const;

export interface PlaybookStep {
  /** Stable id: `default-N` for the default playbook, random for written steps. */
  id: string;
  title: string;
  body: string;
  /** A published service to take at this step (optional). */
  serviceId: string | null;
}

/** The default every chapter shows until its team writes its own. Draft wording for the group (ADR-027). */
export const DEFAULT_PLAYBOOK: readonly PlaybookStep[] = [
  {
    id: 'default-1',
    title: 'Get a referral first',
    body: 'Most jobs are filled through referrals. Before applying cold, ask for a referral: add where you want to work and why you fit (Referrals), and ask in this chapter. Keep your portfolio up to date so people can vouch for you.',
    serviceId: null,
  },
  {
    id: 'default-2',
    title: 'Prepare for the role',
    body: 'Read the job description line by line and list the gaps. Close the biggest one first with a short course or one small project, and ask the chapter for the resources that worked for them.',
    serviceId: null,
  },
  {
    id: 'default-3',
    title: 'Practise interviews',
    body: 'Do at least one mock interview before the real one. Prepare three stories about your work (a problem you solved, a mistake you fixed, something you learned fast), and explain your projects simply.',
    serviceId: null,
  },
  {
    id: 'default-4',
    title: 'Apply and follow up',
    body: 'Apply with a CV tailored to the role, tell your referrer when you have applied, and follow up politely after a week. Track every application so nothing is forgotten.',
    serviceId: null,
  },
  {
    id: 'default-5',
    title: 'Pay it forward',
    body: 'Once you are placed, help the next person: answer questions here, refer people at your company, or offer a session as an opportunity provider.',
    serviceId: null,
  },
];

const step = z.object({
  /** Keep the id when editing an existing step; omit it for a new one. */
  id: z.string().min(1).max(40).optional(),
  title: z.string().trim().min(3).max(PLAYBOOK_LIMITS.titleMax),
  body: z.string().trim().min(10).max(PLAYBOOK_LIMITS.bodyMax),
  serviceId: z.string().min(1).max(64).nullable().default(null),
});

/** PUT /chapters/:slug/playbook: the whole list; an empty list returns the chapter to the default. */
export const PlaybookSchema = z.object({ steps: z.array(step).max(PLAYBOOK_LIMITS.maxSteps) });
export type PlaybookInput = z.input<typeof PlaybookSchema>;

export interface ChapterPlaybook {
  chapter: { slug: string; name: string };
  steps: (PlaybookStep & { service: ServiceSummary | null })[];
  /** True while the chapter shows DEFAULT_PLAYBOOK. */
  isDefault: boolean;
  /** Lead, co-lead or facilitator of the chapter. */
  canEdit: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
}
