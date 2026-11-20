/**
 * App shell, Confluence-style: fixed top navigation bar, collapsible left
 * sidebar ("space" navigation + page tree), page content area.
 * @feature U1
 */
import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { SERVICE_TYPE_LABELS, SERVICE_TYPES } from '@bridge/shared';
import { api, useMe } from '../api';

function Logo() {
  return (
    <span className="flex h-6 w-6 items-center justify-center rounded-[3px] bg-brand-700">
      <svg viewBox="0 0 32 32" className="h-4 w-4" aria-hidden="true">
        <path d="M5 21c3-8 19-8 22 0" stroke="#e8bd51" strokeWidth="3" fill="none" strokeLinecap="round" />
        <path d="M9 21v5M23 21v5M16 14v12" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" />
      </svg>
    </span>
  );
}

const sideLink = ({ isActive }: { isActive: boolean }) =>
  `flex items-center gap-2 rounded-[3px] px-2 py-1.5 text-sm ${isActive ? 'bg-brand-50 font-medium text-brand-800' : 'text-muted hover:bg-hover hover:text-ink'}`;

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

const ICONS = {
  home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  services: 'M4 5h16M4 12h16M4 19h10',
  journey: 'M4 19l5-6 4 3 7-9M20 7v5M20 7h-5',
  provide: 'M12 5v14M5 12h14',
  coordinate: 'M7 8a3 3 0 1 0 0-.01M17 8a3 3 0 1 0 0-.01M3 20c0-3 2-5 4-5s4 2 4 5M13 20c0-3 2-5 4-5s4 2 4 5',
};

export function Layout() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const roles = me?.roles ?? [];
  const isAdmin = roles.includes('admin') || roles.includes('super_admin');

  async function signOut() {
    await api.logout();
    qc.clear();
    navigate('/');
  }

  const sidebar = (
    <nav className="flex h-full flex-col gap-4 overflow-y-auto px-3 py-4" onClick={() => setMobileOpen(false)}>
      <div className="flex items-center gap-2 px-2">
        <span className="flex h-8 w-8 items-center justify-center rounded-[3px] bg-sun-400 text-sm font-bold text-ink">IT</span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-ink">Bridge for IT</p>
          <p className="text-xs text-subtle">Marketplace space</p>
        </div>
      </div>
      <div className="space-y-0.5">
        <NavLink to="/" end className={sideLink}><Icon d={ICONS.home} />Overview</NavLink>
        <NavLink to="/services" end className={sideLink}><Icon d={ICONS.services} />Services</NavLink>
        {roles.includes('seeker') && <NavLink to="/journey" className={sideLink}><Icon d={ICONS.journey} />My journey</NavLink>}
        {roles.includes('provider') && <NavLink to="/provider" className={sideLink}><Icon d={ICONS.provide} />Provide</NavLink>}
        {isAdmin && <NavLink to="/admin" className={sideLink}><Icon d={ICONS.coordinate} />Coordinate</NavLink>}
      </div>
      <div>
        <p className="overline px-2 pb-1">Service types</p>
        <div className="space-y-0.5">
          {SERVICE_TYPES.map((t) => (
            <NavLink key={t} to={`/services?type=${t}`} className="flex items-center gap-2 rounded-[3px] px-2 py-1 text-sm text-muted hover:bg-hover hover:text-ink">
              <span className="text-subtle">›</span>
              {SERVICE_TYPE_LABELS[t]}
            </NavLink>
          ))}
        </div>
      </div>
    </nav>
  );

  return (
    <div className="flex min-h-screen flex-col">
      {/* Thin ocean-to-sun accent strip (U2) */}
      <div className="sticky top-0 z-40 h-[3px] bg-gradient-to-r from-brand-700 via-brand-600 to-sun-400" aria-hidden="true" />
      <header className="sticky top-[3px] z-30 flex h-14 items-center gap-2 border-b border-line bg-white px-3">
        <button className="btn-subtle h-8 w-8 px-0" aria-label="Toggle sidebar" onClick={() => (window.innerWidth < 768 ? setMobileOpen((v) => !v) : setOpen((v) => !v))}>
          <Icon d="M4 6h16M4 12h16M4 18h16" />
        </button>
        <NavLink to="/" className="mr-2 flex items-center gap-2 font-semibold text-ink">
          <Logo />
          <span className="text-[15px]">Bridge</span>
        </NavLink>
        <nav className="hidden items-center gap-1 md:flex">
          <NavLink to="/services" className={({ isActive }) => `rounded-[3px] px-2 py-1.5 text-sm font-medium ${isActive ? 'text-brand-700' : 'text-muted hover:bg-hover'}`}>Services</NavLink>
          {isAdmin && <NavLink to="/admin" className={({ isActive }) => `rounded-[3px] px-2 py-1.5 text-sm font-medium ${isActive ? 'text-brand-700' : 'text-muted hover:bg-hover'}`}>Coordinate</NavLink>}
        </nav>
        {roles.includes('provider') && <NavLink to="/provider" className="btn-primary btn-sm ml-1 hidden sm:inline-flex">+ Create offer</NavLink>}
        <form className="ml-auto hidden w-64 sm:block" onSubmit={(e) => { e.preventDefault(); const q = new FormData(e.currentTarget).get('q'); navigate(`/services?q=${encodeURIComponent(String(q ?? ''))}`); }}>
          <input name="q" className="input h-8" placeholder="Search services" aria-label="Search services" />
        </form>
        {me ? (
          <div className="ml-auto flex items-center gap-2 sm:ml-2">
            <span title={me.email} className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-700 text-xs font-bold text-white">
              {(me.name ?? me.email).split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase()}
            </span>
            <button className="btn-subtle btn-sm" onClick={signOut}>Sign out</button>
          </div>
        ) : (
          <NavLink to="/login" className="btn-primary btn-sm ml-auto sm:ml-2">Sign in</NavLink>
        )}
      </header>

      <div className="flex flex-1">
        {open && <aside className="sticky top-[59px] hidden h-[calc(100vh-59px)] w-60 shrink-0 border-r border-line bg-surface md:block">{sidebar}</aside>}
        {mobileOpen && (
          <div className="fixed inset-0 top-[59px] z-20 md:hidden">
            <div className="absolute inset-0 bg-[#091e427a]" onClick={() => setMobileOpen(false)} />
            <aside className="relative h-full w-64 border-r border-line bg-surface">{sidebar}</aside>
          </div>
        )}
        <main className="min-w-0 flex-1">
          <div className="mx-auto w-full max-w-[1100px] px-4 py-6 md:px-10">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
