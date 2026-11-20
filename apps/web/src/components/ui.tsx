import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { SERVICE_TYPE_LABELS, stateLabel, type ServiceSummary } from '@bridge/shared';

/** Lozenge tones (success / in progress / moved / removed / new / default) per flow state. */
const TONES = {
  success: 'bg-[#dcfff1] text-[#216e4e]',
  inprogress: 'bg-[#e9f2ff] text-[#0055cc]',
  moved: 'bg-[#fff7d6] text-[#a54800]',
  removed: 'bg-[#ffeceb] text-[#ae2e24]',
  new: 'bg-[#f3f0ff] text-[#5e4db2]',
  default: 'bg-[#dcdfe4] text-[#44546f]',
} as const;

const STATE_TONE: Record<string, keyof typeof TONES> = {
  published: 'success', accepted: 'success', completed: 'success', verified: 'success', converted: 'success', approved: 'success',
  in_progress: 'inprogress', in_delivery: 'inprogress', in_design: 'inprogress', under_review: 'inprogress',
  applied: 'moved', submitted: 'moved', pending_approval: 'moved', reported: 'moved', waitlisted: 'moved',
  rejected: 'removed', declined: 'removed', dropped: 'removed',
  recommended: 'new', high: 'removed', medium: 'moved', low: 'default',
};

export function StatusBadge({ status }: { status: string }) {
  return <span className={`lozenge ${TONES[STATE_TONE[status] ?? 'default']}`}>{stateLabel(status)}</span>;
}

/** Confluence-style page header: breadcrumbs, title, byline and actions. */
export function PageHeader({
  crumbs = [],
  title,
  byline,
  actions,
}: {
  crumbs?: { label: string; to?: string }[];
  title: ReactNode;
  byline?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-6 space-y-2">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-sm text-subtle">
        <Link to="/" className="hover:underline">Bridge</Link>
        {crumbs.map((c) => (
          <span key={c.label} className="flex items-center gap-1">
            <span aria-hidden="true">/</span>
            {c.to ? <Link to={c.to} className="hover:underline">{c.label}</Link> : <span>{c.label}</span>}
          </span>
        ))}
      </nav>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="text-[28px] font-semibold leading-8 tracking-[-0.01em] text-ink">{title}</h1>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {byline && <p className="text-sm text-subtle">{byline}</p>}
    </header>
  );
}

export function SectionHeading({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-3 mt-8 flex items-end justify-between gap-3 border-b border-line pb-2">
      <h2 className="text-xl font-semibold text-ink">{children}</h2>
      {aside}
    </div>
  );
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return <p className="py-8 text-center text-sm text-subtle">{label}</p>;
}

export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null;
  const message = error instanceof Error ? error.message : 'Something went wrong';
  return <p className="rounded-[3px] border-l-4 border-[#c9372c] bg-[#ffeceb] px-3 py-2 text-sm text-[#ae2e24]">{message}</p>;
}

/** Info panel, like a Confluence "info" macro. */
export function Panel({ tone = 'info', children }: { tone?: 'info' | 'note' | 'success'; children: ReactNode }) {
  const cls = {
    info: 'border-brand-600 bg-brand-50',
    note: 'border-sun-400 bg-sun-100',
    success: 'border-[#22a06b] bg-[#dcfff1]',
  }[tone];
  return <div className={`rounded-[3px] border-l-4 px-4 py-3 text-sm text-ink ${cls}`}>{children}</div>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-md border border-dashed border-line bg-surface p-6 text-center text-sm text-subtle">{children}</p>;
}

export function seatsText(s: ServiceSummary): string | null {
  if (s.seats === null) return null;
  const left = Math.max(0, s.seats - s.seatsTaken);
  return left === 0 ? 'Full: waitlist open' : `${left} of ${s.seats} seats left`;
}

export function ServiceCard({ service, skillNames }: { service: ServiceSummary; skillNames: Record<string, string> }) {
  const seats = seatsText(service);
  return (
    <Link to={`/services/${service.id}`} className="card group flex flex-col gap-2 transition-shadow hover:shadow-[0_1px_1px_#091e4240,0_0_1px_#091e424f]">
      <div className="flex items-center justify-between gap-2">
        <span className="overline">{SERVICE_TYPE_LABELS[service.serviceType]}</span>
        <span className="text-xs text-subtle">{service.costModel === 'paid_gig' ? service.budget : service.costModel === 'free' ? 'Free' : stateLabel(service.costModel)}</span>
      </div>
      <h3 className="text-base font-semibold leading-snug text-ink group-hover:text-brand-700 group-hover:underline">{service.title}</h3>
      <p className="line-clamp-2 text-sm text-muted">{service.summary}</p>
      <div className="flex flex-wrap gap-1">
        {service.skillIds.slice(0, 4).map((id) => <span key={id} className="chip">{skillNames[id] ?? id}</span>)}
      </div>
      <div className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-line pt-2 text-xs text-subtle">
        {service.providerNames[0] && <span>By {service.providerNames[0]}</span>}
        <span>· {stateLabel(service.mode)}</span>
        {service.duration && <span>· {service.duration}</span>}
        {seats && <span>· {seats}</span>}
        {service.providerRating !== null && <span>· ★ {service.providerRating.toFixed(1)}</span>}
      </div>
    </Link>
  );
}
