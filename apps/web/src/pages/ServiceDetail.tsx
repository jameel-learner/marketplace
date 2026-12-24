/** Service page + S7 enroll/apply; chapters it is listed in (CH10). @feature S7 CH10 */
import { Link, useParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { COST_MODEL_LABELS, SERVICE_TYPE_LABELS, familyOf, stateLabel } from '@bridge/shared';
import { api, useMe, useSkillNames } from '../api';
import { ErrorNote, Loading, PageHeader, StatusBadge, seatsText } from '../components/ui';
import { ServiceChaptersCard } from '../modules/chapters/ServiceChapters';

export function ServiceDetailPage() {
  const { id = '' } = useParams();
  const qc = useQueryClient();
  const { data: me } = useMe();
  const q = useQuery({ queryKey: ['service', id], queryFn: () => api.service(id).then((r) => r.service) });
  const skillNames = useSkillNames(q.data?.industryId);
  const enroll = useMutation({
    mutationFn: () => api.enroll(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['service', id] });
      qc.invalidateQueries({ queryKey: ['journey'] });
    },
  });

  if (q.isLoading) return <Loading />;
  if (q.error || !q.data) return <ErrorNote error={q.error ?? new Error('Not found')} />;
  const s = q.data;
  const isJobLike = s.serviceType === 'job_opening' || s.serviceType === 'freelance_project';
  const canApply = !s.myEnrollment || s.myEnrollment.status === 'recommended';

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <article className="space-y-5 lg:col-span-2">
        <PageHeader
          crumbs={[{ label: 'Services', to: '/services' }, { label: SERVICE_TYPE_LABELS[s.serviceType], to: `/services?type=${s.serviceType}` }]}
          title={s.title}
          byline={<>By {s.providerNames.join(', ')}{s.providerRating !== null ? ` · ★ ${s.providerRating.toFixed(1)}` : ''} · <StatusBadge status={s.status} /></>}
        />
        <p className="text-[16px] leading-6 text-muted">{s.summary}</p>
        <div className="space-y-4 text-[15px] leading-6">
          <p className="whitespace-pre-line text-sm leading-relaxed">{s.description}</p>
          {s.targetPersona && <p className="text-sm"><span className="font-semibold">For: </span>{s.targetPersona}</p>}
          {s.prerequisites && <p className="text-sm"><span className="font-semibold">Prerequisites: </span>{s.prerequisites}</p>}
          <div className="flex flex-wrap gap-1.5">
            {s.skillIds.map((sid) => <span key={sid} className="chip">{skillNames[sid] ?? sid}</span>)}
          </div>
        </div>
      </article>
      <aside className="space-y-4 lg:pt-16">
        <div className="card space-y-3 text-sm">
          <Row label="Opportunity provider" value={s.providerNames.join(', ')} />
          {s.providerRating !== null && <Row label="Provider rating" value={`★ ${s.providerRating.toFixed(1)}`} />}
          <Row label="Mode" value={stateLabel(s.mode)} />
          <Row label="Schedule" value={stateLabel(s.schedule)} />
          {s.duration && <Row label="Duration" value={s.duration} />}
          {s.location && <Row label="Location" value={s.location} />}
          {seatsText(s) && <Row label={s.runs === 'recurring' ? 'Batches' : familyOf(s.serviceType) === 'listing' ? 'Positions' : 'Places'} value={seatsText(s)!} />}
          <Row label="Cost" value={s.budget ? `${COST_MODEL_LABELS[s.costModel]}: ${s.budget}` : COST_MODEL_LABELS[s.costModel]} />
          {s.status !== 'published' && <Row label="Status" value={stateLabel(s.status)} />}
        </div>
        <div className="card space-y-3">
          {s.myEnrollment && (
            <p className="flex items-center gap-2 text-sm">Your status: <StatusBadge status={s.myEnrollment.status} /></p>
          )}
          {!me ? (
            <Link to="/login" className="btn-primary w-full">Sign in to {isJobLike ? 'apply' : 'enroll'}</Link>
          ) : !me.roles.includes('seeker') ? (
            <p className="text-sm text-muted">Only job seekers can enroll. Sign in with a job seeker account.</p>
          ) : canApply && s.status === 'published' ? (
            <button className="btn-primary w-full" disabled={enroll.isPending} onClick={() => enroll.mutate()}>
              {isJobLike ? 'Apply' : 'Enroll'}
            </button>
          ) : null}
          <ErrorNote error={enroll.error} />
          <p className="text-xs text-muted">A facilitator reviews every application, confirms your place and adds you to a batch or project.</p>
        </div>
        <ServiceChaptersCard serviceId={s.id} />
      </aside>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <span className="text-muted">{label}</span>
      <span className="text-right font-medium">{value}</span>
    </div>
  );
}
