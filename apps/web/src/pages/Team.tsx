/**
 * Platform team (A20): super admins add or remove super admins and facilitators by email.
 * The person signs up first; the role works on their next page load.
 * @feature A20
 */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PLATFORM_ROLE_LABELS, type PlatformRole, type TeamMember } from '@bridge/shared';
import { api, useIndustries, useMe } from '../api';
import { Empty, ErrorNote, Loading } from '../components/ui';

export function TeamTab() {
  const qc = useQueryClient();
  const { data: me } = useMe();
  const { data: industries } = useIndustries();
  const q = useQuery({ queryKey: ['admin', 'team'], queryFn: () => api.adminTeam() });
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<PlatformRole>('admin');
  const [industryId, setIndustryId] = useState('*');
  const done = (r: { team: TeamMember[] }) => qc.setQueryData(['admin', 'team'], r);
  const grant = useMutation({
    mutationFn: () => api.adminTeamGrant({ email, role, industryId: role === 'super_admin' ? '*' : industryId }),
    onSuccess: (r) => (done(r), setEmail('')),
  });
  const revoke = useMutation({ mutationFn: (m: TeamMember) => api.adminTeamRevoke({ userId: m.userId, role: m.role, industryId: m.industryId }), onSuccess: done });
  const industryName = (id: string) => (id === '*' ? 'All industries' : industries?.find((i) => i.id === id)?.name ?? id);

  if (q.isLoading) return <Loading />;
  return (
    <div className="space-y-6">
      <form
        className="card space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          grant.mutate();
        }}
      >
        <h2 className="text-base font-semibold">Add to the team</h2>
        <p className="text-sm text-muted">
          The person signs up on Bridge first. <b>Super admins</b> can do everything, including managing this team.{' '}
          <b>Facilitators</b> approve and manage offers, services, chapters and outcomes in their industry.
        </p>
        <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto_auto]">
          <input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Their email address" aria-label="Email" />
          <select className="input" value={role} onChange={(e) => setRole(e.target.value as PlatformRole)} aria-label="Role">
            <option value="admin">{PLATFORM_ROLE_LABELS.admin}</option>
            <option value="super_admin">{PLATFORM_ROLE_LABELS.super_admin}</option>
          </select>
          {role === 'admin' && (
            <select className="input" value={industryId} onChange={(e) => setIndustryId(e.target.value)} aria-label="Industry">
              <option value="*">All industries</option>
              {industries?.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
            </select>
          )}
          <button className="btn-primary" disabled={grant.isPending || !email}>{grant.isPending ? 'Adding…' : 'Add'}</button>
        </div>
        <ErrorNote error={grant.error} />
      </form>

      <ErrorNote error={q.error ?? revoke.error} />
      {q.data?.team.length ? (
        <div className="card divide-y divide-line p-0">
          {q.data.team.map((m) => (
            <div key={`${m.userId}-${m.role}-${m.industryId}`} className="flex flex-wrap items-center gap-3 px-5 py-3">
              <span className="min-w-0 flex-1 text-sm">
                <span className="font-medium">{m.name ?? m.email}</span>
                {m.name && <span className="text-muted"> · {m.email}</span>}
              </span>
              <span className="text-sm">{PLATFORM_ROLE_LABELS[m.role]}{m.role === 'admin' ? ` · ${industryName(m.industryId)}` : ''}</span>
              {!(m.role === 'super_admin' && m.userId === me?.id) && (
                <button
                  className="btn-subtle btn-sm"
                  disabled={revoke.isPending}
                  onClick={() => revoke.mutate(m)}
                >
                  Remove
                </button>
              )}
            </div>
          ))}
        </div>
      ) : (
        <Empty>No one on the team yet.</Empty>
      )}
    </div>
  );
}
