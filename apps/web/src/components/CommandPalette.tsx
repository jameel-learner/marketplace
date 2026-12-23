/**
 * Ctrl/⌘+K command palette: jump to any page, track or service with the keyboard.
 * Live service search goes through the same typed API client as the rest of the app.
 * @feature U5
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { SERVICE_TYPE_LABELS, TRACKS } from '@bridge/shared';
import { api, useMe } from '../api';
import { ICONS, Icon, TypeTile } from './ui';

interface Item {
  id: string;
  label: string;
  hint: string;
  to: string;
  icon?: string;
  service?: Parameters<typeof TypeTile>[0]['type'];
}

export function CommandPalette({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const { data: me } = useMe();
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => input.current?.focus(), []);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 180);
    return () => clearTimeout(t);
  }, [q]);

  const search = useQuery({
    queryKey: ['palette', debounced],
    queryFn: () => api.services({ q: debounced }),
    enabled: debounced.length >= 2,
  });

  const items = useMemo<Item[]>(() => {
    const roles = me?.roles ?? [];
    const pages: Item[] = [
      { id: 'p-home', label: 'Home', hint: 'Page', to: '/', icon: ICONS.home },
      { id: 'p-about', label: 'About Bridge', hint: 'Page', to: '/about', icon: ICONS.globe },
      { id: 'p-services', label: 'Services', hint: 'Counselling, training, workshops, mentoring', to: '/services', icon: ICONS.services },
      { id: 'p-opportunities', label: 'Careers and Opportunities', hint: 'Jobs and internships, freelance work, franchises', to: '/opportunities', icon: ICONS.briefcase },
      { id: 'p-mentors', label: 'Find a mentor', hint: 'Mentors by domain', to: '/mentors', icon: ICONS.users },
      { id: 'p-contact', label: 'Register or contact', hint: 'Page', to: '/contact', icon: ICONS.mail },
      { id: 'p-privacy', label: 'Privacy', hint: 'Page', to: '/privacy', icon: ICONS.lock },
      ...(roles.includes('seeker') ? [{ id: 'p-recipient', label: 'Job seeker page', hint: 'Details, portfolio, needs, batches and projects', to: '/recipient', icon: ICONS.hand }] : []),
      ...(roles.includes('provider') ? [{ id: 'p-donor', label: 'Opportunity provider page', hint: 'Offerings and company listings', to: '/donor', icon: ICONS.gift }] : []),
      ...(roles.includes('admin') || roles.includes('super_admin')
        ? [{ id: 'p-facilitate', label: 'Facilitator console', hint: 'Match, then finalize batches and projects', to: '/facilitate', icon: ICONS.coordinate }]
        : []),
      ...(!me ? [{ id: 'p-login', label: 'Register or sign in', hint: 'Page', to: '/login', icon: ICONS.lock }] : []),
      ...TRACKS.map((t) => ({ id: `t-${t.id}`, label: `${t.label} track`, hint: t.blurb, to: `/services?track=${t.id}`, icon: ICONS.route })),
    ];
    const needle = q.trim().toLowerCase();
    const matchedPages = needle ? pages.filter((p) => p.label.toLowerCase().includes(needle) || p.hint.toLowerCase().includes(needle)) : pages;
    const services: Item[] = (search.data?.services ?? []).slice(0, 8).map((s) => ({
      id: s.id,
      label: s.title,
      hint: `${SERVICE_TYPE_LABELS[s.serviceType]} · ${s.providerNames[0] ?? ''}`,
      to: `/services/${s.id}`,
      service: s.serviceType,
    }));
    return [...matchedPages, ...services];
  }, [q, me, search.data]);

  useEffect(() => setActive(0), [q]);

  function go(item: Item | undefined) {
    if (!item) return;
    navigate(item.to);
    onClose();
  }

  function onKey(e: React.KeyboardEvent) {
    if (e.key === 'Escape') onClose();
    else if (e.key === 'ArrowDown') (e.preventDefault(), setActive((i) => Math.min(items.length - 1, i + 1)));
    else if (e.key === 'ArrowUp') (e.preventDefault(), setActive((i) => Math.max(0, i - 1)));
    else if (e.key === 'Enter') (e.preventDefault(), go(items[active]));
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-[#091e427a] px-4 pt-[12vh] backdrop-blur-[2px]" onMouseDown={onClose} role="dialog" aria-modal="true" aria-label="Search Bridge">
      <div className="animate-pop w-full max-w-xl overflow-hidden rounded-xl border border-line bg-card shadow-2xl" onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2 border-b border-line px-4">
          <Icon d={ICONS.search} className="h-5 w-5 text-subtle" />
          <input
            ref={input}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={onKey}
            placeholder="Search services, tracks and pages…"
            className="h-14 flex-1 bg-transparent text-[15px] text-ink placeholder:text-subtle focus:outline-none"
            aria-label="Search"
          />
          <kbd className="rounded border border-line px-1.5 text-[10px] font-semibold text-subtle">Esc</kbd>
        </div>
        <ul className="max-h-[50vh] overflow-y-auto p-2" role="listbox">
          {items.length === 0 && <li className="px-3 py-6 text-center text-sm text-subtle">{search.isFetching ? 'Searching…' : 'No matches'}</li>}
          {items.map((it, i) => (
            <li key={it.id} role="option" aria-selected={i === active}>
              <button
                onMouseEnter={() => setActive(i)}
                onClick={() => go(it)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors ${i === active ? 'bg-brand-50' : ''}`}
              >
                {it.service ? (
                  <TypeTile type={it.service} size="sm" />
                ) : (
                  <span className="flex h-7 w-7 items-center justify-center rounded-md bg-raised text-muted"><Icon d={it.icon ?? ICONS.services} /></span>
                )}
                <span className="min-w-0 flex-1">
                  <span className={`block truncate text-sm font-medium ${i === active ? 'text-brand-800' : 'text-ink'}`}>{it.label}</span>
                  <span className="block truncate text-xs text-subtle">{it.hint}</span>
                </span>
                {i === active && <kbd className="rounded border border-line bg-card px-1.5 text-[10px] text-subtle">Enter</kbd>}
              </button>
            </li>
          ))}
        </ul>
        <div className="flex items-center gap-4 border-t border-line bg-raised px-4 py-2 text-[11px] text-subtle">
          <span>↑↓ to move</span><span>Enter to open</span><span>Esc to close</span>
          <span className="ml-auto">{debounced.length >= 2 ? `${search.data?.services.length ?? 0} services found` : 'Type 2+ letters to search services'}</span>
        </div>
      </div>
    </div>
  );
}
