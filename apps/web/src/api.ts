import { QueryClient, useQuery } from '@tanstack/react-query';
import { createApiClient } from '@bridge/shared';

/** Same origin in dev (Vite proxy) and prod (one Worker): cookie session, no token. */
export const api = createApiClient({ baseUrl: '' });

export const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false } },
});

export function useMe() {
  return useQuery({ queryKey: ['me'], queryFn: () => api.me().then((r) => r.me) });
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

/** id -> name lookup for skills of an industry. */
export function useSkillNames(industryId: string | null | undefined): Record<string, string> {
  const { data } = useTaxonomy(industryId);
  return Object.fromEntries((data?.skills ?? []).map((s) => [s.id, s.name]));
}
