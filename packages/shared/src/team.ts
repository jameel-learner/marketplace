/**
 * Platform team (A20): super admins appoint super admins and facilitators by email.
 * @feature A20
 */
import { z } from 'zod';

export const PLATFORM_ROLES = ['super_admin', 'admin'] as const;
export type PlatformRole = (typeof PLATFORM_ROLES)[number];
export const PLATFORM_ROLE_LABELS: Record<PlatformRole, string> = { super_admin: 'Super admin', admin: 'Facilitator' };

export interface TeamMember {
  userId: string;
  name: string | null;
  email: string;
  role: PlatformRole;
  /** '*' = every industry. Super admins are always '*'. */
  industryId: string;
}

export const TeamGrantSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  role: z.enum(PLATFORM_ROLES),
  industryId: z.string().trim().min(1).max(40).default('*'),
});
export type TeamGrant = z.input<typeof TeamGrantSchema>;

export const TeamRevokeSchema = z.object({
  userId: z.string().min(1).max(64),
  role: z.enum(PLATFORM_ROLES),
  industryId: z.string().min(1).max(40),
});
export type TeamRevoke = z.infer<typeof TeamRevokeSchema>;
