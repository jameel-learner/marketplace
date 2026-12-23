/**
 * People directory for facilitators (A21): every real account with what they have done and what waits for a
 * facilitator. Personal details are shown to facilitators only.
 * @feature A21
 */
import type { Role } from './constants';

export interface PersonChapter {
  slug: string;
  name: string;
  /** A sample chapter, hidden from live pages (H7): the person should be invited into a real one. */
  hidden: boolean;
}

export interface Person {
  id: string;
  name: string | null;
  email: string;
  roles: Role[];
  industryId: string | null;
  /** Finished onboarding (has a profile). */
  onboarded: boolean;
  joinedAt: string;
  /** Offer status -> count (drafts included: the donor has started but not submitted). */
  offers: Record<string, number>;
  /** Goal types of active needs. */
  needs: string[];
  /** Application (enrollment) status -> count. */
  applications: Record<string, number>;
  chapters: PersonChapter[];
  /** Items a facilitator can act on now: offers to review plus applications to decide. */
  waiting: number;
}
