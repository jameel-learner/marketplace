/** Shared UI kit. Colours come only from theme tokens (U3). @feature U1 U3 U4 */
import type { CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router';
import { COST_MODEL_LABELS, SERVICE_TYPE_LABELS, SERVICE_TYPES, familyOf, stateLabel, type ServiceSummary, type ServiceType } from '@bridge/shared';
import { stagger, trackSpotlight, useCountUp } from '../lib/motion';

// ── Lozenges ────────────────────────────────────────────────────────────────

const STATE_TONE: Record<string, 'success' | 'inprogress' | 'moved' | 'removed' | 'new' | 'default'> = {
  published: 'success', accepted: 'success', completed: 'success', verified: 'success', converted: 'success', approved: 'success',
  in_progress: 'inprogress', in_delivery: 'inprogress', in_design: 'inprogress', under_review: 'inprogress',
  applied: 'moved', submitted: 'moved', pending_approval: 'moved', reported: 'moved', waitlisted: 'moved',
  rejected: 'removed', declined: 'removed', dropped: 'removed',
  recommended: 'new', high: 'removed', medium: 'moved', low: 'default',
  planned: 'new', cancelled: 'removed',
  // FL6 chapters (v3)
  proposed: 'new', active: 'success', paused: 'moved', withdrawn: 'default', archived: 'default',
  // FL8 help requests (v3)
  open: 'new', triaged: 'inprogress', resolved: 'success', closed: 'default',
};
export const toneOf = (status: string) => STATE_TONE[status] ?? 'default';

export function StatusBadge({ status }: { status: string }) {
  return <span className={`lozenge lz-${toneOf(status)}`}>{stateLabel(status)}</span>;
}

// ── Page furniture ──────────────────────────────────────────────────────────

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
    <header className="animate-in mb-6 space-y-2">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-sm text-subtle">
        <Link to="/" className="hover:text-ink hover:underline">Bridge</Link>
        {crumbs.map((c) => (
          <span key={c.label} className="flex items-center gap-1">
            <span aria-hidden="true">/</span>
            {c.to ? <Link to={c.to} className="hover:text-ink hover:underline">{c.label}</Link> : <span>{c.label}</span>}
          </span>
        ))}
      </nav>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="text-[28px] font-bold leading-8 tracking-[-0.015em] text-ink">{title}</h1>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {byline && <p className="text-sm text-subtle">{byline}</p>}
    </header>
  );
}

export function SectionHeading({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-3 mt-10 flex items-end justify-between gap-3 border-b border-line pb-2">
      <h2 className="text-xl font-semibold text-ink">{children}</h2>
      {aside}
    </div>
  );
}

/** Shimmer placeholders instead of a "Loading…" line. */
export function Loading({ variant = 'lines', count = 3 }: { label?: string; variant?: 'lines' | 'cards'; count?: number }) {
  if (variant === 'cards') {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true" aria-label="Loading">
        {Array.from({ length: count }, (_, i) => (
          <div key={i} className="card space-y-3">
            <div className="flex items-center gap-3"><div className="skeleton h-9 w-9" /><div className="skeleton h-3 w-24" /></div>
            <div className="skeleton h-4 w-4/5" />
            <div className="skeleton h-3 w-full" />
            <div className="skeleton h-3 w-2/3" />
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="space-y-3 py-4" aria-busy="true" aria-label="Loading">
      {Array.from({ length: count }, (_, i) => <div key={i} className="skeleton h-4" style={{ width: `${90 - i * 15}%` }} />)}
    </div>
  );
}

export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null;
  const message = error instanceof Error ? error.message : 'Something went wrong';
  return <p className="lz-removed rounded-[3px] border-l-4 border-current px-3 py-2 text-sm">{message}</p>;
}

/** Info panel, like a Confluence "info" macro. */
export function Panel({ tone = 'info', children }: { tone?: 'info' | 'note' | 'success'; children: ReactNode }) {
  const cls = {
    info: 'border-brand-600 bg-brand-50',
    note: 'border-sun-400 bg-sun-100',
    success: 'border-[var(--lz-success-fg)] bg-[var(--lz-success-bg)]',
  }[tone];
  return <div className={`rounded-[3px] border-l-4 px-4 py-3 text-sm text-ink ${cls}`}>{children}</div>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-lg border border-dashed border-line bg-raised p-6 text-center text-sm text-subtle">{children}</p>;
}

// ── Service-type identity (categorical hue + icon, always shown with its label) ──

const TYPE_ICON: Record<ServiceType, string> = {
  training: 'M2 5h7a3 3 0 0 1 3 3v12a2 2 0 0 0-2-2H2zM22 5h-7a3 3 0 0 0-3 3v12a2 2 0 0 1 2-2h8z',
  mentoring: 'M16 20v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 10a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 20v-2a4 4 0 0 0-3-3.9M16 2.1a4 4 0 0 1 0 7.8',
  job_opening: 'M3 7h18v13H3zM8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18',
  freelance_project: 'M8 6l-6 6 6 6M16 6l6 6-6 6M14 4l-4 16',
  career_coaching: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20M16 8l-2 6-6 2 2-6z',
  mock_interview: 'M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3M19 10v2a7 7 0 0 1-14 0v-2M12 19v3',
  workshop: 'M12 3l2.4 5.6L20 11l-5.6 2.4L12 19l-2.4-5.6L4 11l5.6-2.4z',
  program: 'M12 2l10 5-10 5L2 7zM2 17l10 5 10-5M2 12l10 5 10-5',
  franchise: 'M3 9l1.5-5h15L21 9M3 9h18v2a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0zM5 13v8h14v-8M10 21v-5h4v5',
};

/**
 * Eight validated identity hues (ADR-014). The ninth type, franchise, shares the job-opening hue:
 * both are company listings (ADR-015), and a hue never appears without its label and icon.
 */
export const typeHue = (t: ServiceType) => `var(--t-${(t === 'franchise' ? SERVICE_TYPES.indexOf('job_opening') : SERVICE_TYPES.indexOf(t)) + 1})`;

export function Icon({ d, className = 'h-4 w-4', style }: { d: string; className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} style={style} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

export function TypeTile({ type, size = 'md' }: { type: ServiceType; size?: 'sm' | 'md' }) {
  // White glyph on the hue; dark glyph on yellow (slot 4) for contrast.
  const ink = type === 'freelance_project' ? '#10304f' : '#ffffff';
  const box = size === 'sm' ? 'h-7 w-7' : 'h-9 w-9';
  return (
    <span className={`flex ${box} items-center justify-center rounded-md shadow-sm`} style={{ background: typeHue(type), color: ink }}>
      <Icon d={TYPE_ICON[type]} className={size === 'sm' ? 'h-3.5 w-3.5' : 'h-[18px] w-[18px]'} />
    </span>
  );
}

// ── Cards ───────────────────────────────────────────────────────────────────

export function seatsText(s: ServiceSummary): string | null {
  if (s.seats === null) return null;
  // ADR-036/037: a recurring service stays open and runs in batches (seats = batch size); a one-time one fills.
  if (s.runs === 'recurring') return `Open all year · batches of up to ${s.seats}`;
  const left = Math.max(0, s.seats - s.seatsTaken);
  const unit = familyOf(s.serviceType) === 'listing' ? 'positions' : 'places';
  return left === 0 ? 'Full: waitlist open' : `${left} of ${s.seats} ${unit} left`;
}

export function initials(name: string) {
  return name.split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase();
}

export function CostPill({ s }: { s: ServiceSummary }) {
  if (s.costModel === 'paid_gig') return <span className="rounded-full bg-sun-100 px-2 py-0.5 text-xs font-semibold text-sun-700">{s.budget}</span>;
  if (s.costModel === 'salaried') return <span className="lz-inprogress rounded-full px-2 py-0.5 text-xs font-semibold">Full-time role</span>;
  if (s.costModel === 'free') return <span className="lz-success rounded-full px-2 py-0.5 text-xs font-semibold">Free</span>;
  if (s.costModel === 'investment') return <span className="lz-new rounded-full px-2 py-0.5 text-xs font-semibold">Franchise</span>;
  return <span className="chip">{COST_MODEL_LABELS[s.costModel]}</span>;
}

export function ServiceCard({ service: s, skillNames, index = 0 }: { service: ServiceSummary; skillNames: Record<string, string>; index?: number }) {
  const seats = seatsText(s);
  const showFill = !!s.seats && s.runs === 'one_time';
  const fill = showFill ? Math.min(100, Math.round((s.seatsTaken / s.seats!) * 100)) : 0;
  const provider = s.providerNames[0];
  return (
    <Link
      to={`/services/${s.id}`}
      onMouseMove={trackSpotlight}
      style={stagger(index)}
      className="card card-interactive animate-in group flex flex-col gap-3 pt-5"
    >
      <span className="card-accent" style={{ background: typeHue(s.serviceType) }} aria-hidden="true" />
      <div className="flex items-center gap-3">
        <TypeTile type={s.serviceType} />
        <div className="min-w-0 flex-1">
          <p className="overline">{SERVICE_TYPE_LABELS[s.serviceType]}</p>
          <p className="truncate text-xs text-subtle">{stateLabel(s.mode)}{s.duration ? ` · ${s.duration}` : ''}{s.location ? ` · ${s.location}` : ''}</p>
        </div>
        <CostPill s={s} />
      </div>
      <h3 className="text-[15px] font-semibold leading-snug text-ink transition-colors group-hover:text-brand-700">{s.title}</h3>
      <p className="line-clamp-2 text-sm text-muted">{s.summary}</p>
      <div className="flex flex-wrap gap-1">
        {s.skillIds.slice(0, 4).map((id) => <span key={id} className="chip">{skillNames[id] ?? id}</span>)}
        {s.skillIds.length > 4 && <span className="chip">+{s.skillIds.length - 4}</span>}
      </div>
      {seats && (
        <div className="space-y-1">
          {showFill && (
            <div className="h-1.5 overflow-hidden rounded-full bg-raised">
              <div className="grow-x h-full rounded-full bg-gradient-to-r from-brand-700 to-brand-600" style={{ width: `${Math.max(fill, 3)}%` }} />
            </div>
          )}
          <p className="text-[11px] text-subtle">{seats}</p>
        </div>
      )}
      <div className="mt-auto flex items-center gap-2 border-t border-line pt-3 text-xs text-subtle">
        {provider && (
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-50 text-[10px] font-bold text-brand-800">{initials(provider)}</span>
        )}
        <span className="min-w-0 flex-1 truncate">{provider ?? 'Bridge'}{s.providerNames.length > 1 ? ` +${s.providerNames.length - 1}` : ''}</span>
        {s.providerRating !== null && <span className="font-semibold text-sun-700">★ {s.providerRating.toFixed(1)}</span>}
        <span className="text-brand-700 opacity-0 transition-all duration-200 group-hover:translate-x-1 group-hover:opacity-100" aria-hidden="true">→</span>
      </div>
    </Link>
  );
}

// ── Data display ────────────────────────────────────────────────────────────

/** Animated fit-score ring (0-100). The number is always printed, so colour is never the only cue. */
export function ScoreRing({ score, size = 52 }: { score: number; size?: number }) {
  const r = size / 2 - 5;
  const len = 2 * Math.PI * r;
  const tone = score >= 80 ? 'var(--lz-success-fg)' : score >= 60 ? 'var(--c-brand-600)' : 'var(--lz-moved-fg)';
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }} title={`${score}% fit`}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--c-raised)" strokeWidth="5" />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke={tone} strokeWidth="5" strokeLinecap="round"
          strokeDasharray={len} strokeDashoffset={len * (1 - score / 100)}
          style={{ ['--ring-len' as string]: `${len}`, animation: 'ring-fill 1s cubic-bezier(.2,.7,.2,1) both' }}
        />
      </svg>
      <span className="absolute text-xs font-bold text-ink">{score}%</span>
    </span>
  );
}

/** KPI tile: icon, label, count-up number. */
export function StatTile({ label, value, icon, hue = 'var(--c-brand-700)', caption, index = 0 }: {
  label: string; value: number | undefined; icon: string; hue?: string; caption?: string; index?: number;
}) {
  const n = useCountUp(value);
  return (
    <div className="card card-interactive animate-in flex items-start gap-3" style={stagger(index, 70)} onMouseMove={trackSpotlight}>
      <span className="flex h-10 w-10 items-center justify-center rounded-lg" style={{ background: `color-mix(in srgb, ${hue} 16%, transparent)`, color: hue }}>
        <Icon d={icon} className="h-5 w-5" />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-medium text-subtle">{label}</p>
        <p className="text-[28px] font-bold leading-8 tracking-tight text-ink tabular-nums">{value === undefined ? '–' : n.toLocaleString('en-IN')}</p>
        {caption && <p className="text-[11px] text-subtle">{caption}</p>}
      </div>
    </div>
  );
}

export const ICONS = {
  home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  services: 'M4 5h16M4 12h16M4 19h10',
  journey: 'M4 19l5-6 4 3 7-9M20 7v5M20 7h-5',
  provide: 'M12 5v14M5 12h14',
  coordinate: 'M7 8a3 3 0 1 0 0-.01M17 8a3 3 0 1 0 0-.01M3 20c0-3 2-5 4-5s4 2 4 5M13 20c0-3 2-5 4-5s4 2 4 5',
  users: 'M16 20v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 10a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 20v-2a4 4 0 0 0-3-3.9M16 2.1a4 4 0 0 1 0 7.8',
  heart: 'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z',
  layers: 'M12 2l10 5-10 5L2 7zM2 17l10 5 10-5M2 12l10 5 10-5',
  check: 'M22 11.1V12a10 10 0 1 1-5.9-9.1M22 4L12 14l-3-3',
  inbox: 'M22 12h-6l-2 3h-4l-2-3H2M5.5 5h13L22 12v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6z',
  briefcase: 'M3 7h18v13H3zM8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16M21 21l-4.3-4.3',
  sun: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10M12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4',
  moon: 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z',
  shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
  cpu: 'M4 4h16v16H4zM9 9h6v6H9zM9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3',
  spark: 'M12 3l2.4 5.6L20 11l-5.6 2.4L12 19l-2.4-5.6L4 11l5.6-2.4z',
  chart: 'M3 3v18h18M7 15l4-4 4 3 5-6',
  flask: 'M9 3h6M10 3v6L4 19a2 2 0 0 0 1.7 3h12.6a2 2 0 0 0 1.7-3L14 9V3',
  bolt: 'M13 2L3 14h9l-1 8 10-12h-9z',
  globe: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20',
  lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
  route: 'M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4M18 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4M6 15V9a4 4 0 0 1 4-4h6M18 9v6a4 4 0 0 1-4 4H8',
  gift: 'M20 12v10H4V12M2 7h20v5H2zM12 22V7M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7',
  hand: 'M18 11V6a2 2 0 0 0-4 0v5M14 10V4a2 2 0 0 0-4 0v6M10 10.5V6a2 2 0 0 0-4 0v8a8 8 0 0 0 16 0v-3a2 2 0 0 0-4 0',
  calendar: 'M3 6h18v15H3zM16 3v6M8 3v6M3 11h18',
  building: 'M3 21h18M5 21V5l7-3v19M19 21V9l-7-3M9 9h.01M9 13h.01M9 17h.01M15 13h.01M15 17h.01',
  folder: 'M3 7a2 2 0 0 1 2-2h4l2 3h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  user: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8',
  flag: 'M4 22V4M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1',
  trash: 'M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6',
  mail: 'M3 5h18v14H3zM3 6l9 7 9-7',
  chat: 'M21 12a8 8 0 0 1-11.9 7L3 21l2-5.6A8 8 0 1 1 21 12z',
  circles: 'M9 12a5 5 0 1 0 0-.01M15 12a5 5 0 1 0 0-.01',
  help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01',
};
