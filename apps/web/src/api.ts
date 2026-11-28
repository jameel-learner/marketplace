import { QueryClient, useQuery } from '@tanstack/react-query';
import { createApiClient, type Me, type ModuleId, type ProfileInput } from '@bridge/shared';

/** Same origin in dev (Vite proxy) and prod (one Worker): cookie session, no token. */
export const api = createApiClient({ baseUrl: '' });

export const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false } },
});

export function useMe() {
  return useQuery({ queryKey: ['me'], queryFn: () => api.me().then((r) => r.me) });
}

/** PL2: version, build stamp and enabled modules of the live Worker. */
export function useMeta() {
  return useQuery({ queryKey: ['meta'], queryFn: api.meta, staleTime: 10 * 60_000 });
}

/** True when the Worker has this v3 module switched on (ADR-017). */
export function useModule(id: ModuleId): boolean {
  return useMeta().data?.modules.includes(id) ?? false;
}

export function useTaxonomy(industryId: string | null | undefined) {
  return useQuery({
    queryKey: ['taxonomy', industryId],
    queryFn: () => api.taxonomy(industryId!),
    enabled: !!industryId,
    staleTime: 10 * 60_000,
  });
}

export function useIndustries() {
  return useQuery({ queryKey: ['industries'], queryFn: () => api.industries().then((r) => r.industries), staleTime: 10 * 60_000 });
}

/** Batches and projects I am in (recipient) or deliver (donor). A19 */
export function useMyDeliveries(enabled = true) {
  return useQuery({ queryKey: ['deliveries', 'mine'], queryFn: api.myDeliveries, enabled });
}

/**
 * The profile PUT replaces every field, so edits start from the full current profile.
 * That way a user who is both donor and recipient never loses the other page's fields.
 */
export function profileInput(me: Me): ProfileInput {
  const p = me.profile;
  return {
    name: me.name ?? undefined,
    headline: p.headline,
    location: p.location,
    yearsExperience: p.yearsExperience,
    currentStatus: p.currentStatus,
    providerType: p.providerType,
    survivalStory: p.survivalStory,
    weeklyHours: p.weeklyHours,
    organisation: p.organisation,
  };
}

/** Where a signed-in user lands, following the flowchart (ADR-015). */
export function homeFor(me: Me): string {
  if (!me.name || me.roles.length === 0) return '/onboarding';
  if (me.roles.includes('admin') || me.roles.includes('super_admin')) return '/facilitate';
  return me.roles.includes('seeker') ? '/recipient' : '/donor';
}

/** id -> name lookup for skills of an industry. */
export function useSkillNames(industryId: string | null | undefined): Record<string, string> {
  const { data } = useTaxonomy(industryId);
  return Object.fromEntries((data?.skills ?? []).map((s) => [s.id, s.name]));
}
