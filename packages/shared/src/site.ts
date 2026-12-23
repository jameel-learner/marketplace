/**
 * Public site (U7–U9, S18–S19): contact form and mentor directory.
 * @feature U9 S19
 */
import { z } from 'zod';
import type { ServiceType } from './constants';

export const CONTACT_TOPICS = ['general', 'need_help', 'can_help', 'mentoring', 'privacy', 'other'] as const;
export type ContactTopic = (typeof CONTACT_TOPICS)[number];
export const CONTACT_TOPIC_LABELS: Record<ContactTopic, string> = {
  general: 'A general question',
  need_help: 'I need help (job, training or a mentor)',
  can_help: 'I can help (offer an opportunity or mentor)',
  mentoring: 'Mentoring',
  privacy: 'My data and privacy',
  other: 'Something else',
};
/** Per sender per day, and for the whole site per day. */
export const CONTACT_LIMITS = { perSenderDay: 3, globalDay: 100 } as const;

export const ContactSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().toLowerCase().email().max(254),
  topic: z.enum(CONTACT_TOPICS),
  message: z.string().trim().min(10).max(2000),
  /** F4: nothing is saved without consent. */
  consent: z.literal(true),
});
export type ContactInput = z.input<typeof ContactSchema>;

/** Service types a mentor offers (S19). */
export const MENTOR_TYPES = ['mentoring', 'career_coaching', 'mock_interview'] as const satisfies readonly ServiceType[];

export interface Mentor {
  userId: string;
  name: string;
  services: { id: string; title: string; serviceType: ServiceType; skillIds: string[] }[];
}
