/**
 * App shell, Confluence-style: glass top bar, collapsible left "space" sidebar with a
 * page tree, page content with a transition on every route change.
 * Module pages (v3) appear in the navigation only when /api/meta lists the module.
 * @feature U1 U3 U4 U5 PL2
 */
import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { LISTING_TYPES, OFFERING_TYPES, SERVICE_TYPE_LABELS, TRACKS } from '@bridge/shared';
import { api, useMe, useModule } from '../api';
import { useTheme } from '../lib/theme';
import { CommandPalette } from './CommandPalette';
import { ICONS, Icon, initials, typeHue } from './ui';

function Logo() {
  return (
    <span className="flex h-7 w-7 items-center justify-center rounded-md bg-gradient-to-br from-brand-700 to-[#0b8fb0] shadow-sm">
      <svg viewBox="0 0 32 32" className="h-4 w-4" aria-hidden="true">
        <path d="M5 21c3-8 19-8 22 0" stroke="#e8bd51" strokeWidth="3" fill="none" strokeLinecap="round" />
        <path d="M9 21v5M23 21v5M16 14v12" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" />
      </svg>
    </span>
  );
}

const sideLink = ({ isActive }: { isActive: boolean }) =>
  `relative flex items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors ${
    isActive
      ? 'bg-brand-50 font-semibold text-brand-800 before:absolute before:-left-3 before:top-1 before:bottom-1 before:w-[3px] before:rounded-r before:bg-brand-700'
      : 'text-muted hover:bg-hover hover:text-ink'
  }`;

export function Layout() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const { theme, toggle } = useTheme();
  const [open, setOpen] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [palette, setPalette] = useState(false);
  const roles = me?.roles ?? [];
  const isAdmin = roles.includes('admin') || roles.includes('super_admin');
  const chaptersOn = useModule('chapters');
  const referralsOn = useModule('referrals');
  const recognitionOn = useModule('recognition');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPalette((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => setMobileOpen(false), [location.pathname, location.search]);
  // A new page starts at the top (in-page #anchors keep their own scroll).
  useEffect(() => {
    if (!location.hash) window.scrollTo(0, 0);
  }, [location.pathname, location.hash]);

  async function signOut() {
    await api.logout();
    qc.clear();
    navigate('/');
  }

  const sidebar = (
    <nav className="flex h-full flex-col gap-5 overflow-y-auto px-3 py-4">
      <div className="flex items-center gap-2.5 px-2">
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-sun-400 to-sunset-500 text-sm font-extrabold text-[#10304f] shadow-sm">IT</span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-ink">Bridge for IT</p>
          <p className="text-xs text-subtle">Marketplace space</p>
        </div>
      </div>
      <div className="space-y-0.5 pl-1">
        <NavLink to="/" end className={sideLink}><Icon d={ICONS.home} />Overview</NavLink>
        <NavLink to="/services" end className={sideLink}><Icon d={ICONS.services} />Services</NavLink>
        {chaptersOn && <NavLink to="/chapters" className={sideLink}><Icon d={ICONS.circles} />Chapters</NavLink>}
        {referralsOn && me && <NavLink to="/referrals" className={sideLink}><Icon d={ICONS.route} />Referrals</NavLink>}
        {recognitionOn && me && <NavLink to="/recognition" className={sideLink}><Icon d={ICONS.spark} />Recognition</NavLink>}
        {roles.includes('seeker') && <NavLink to="/recipient" className={sideLink}><Icon d={ICONS.hand} />Recipient page</NavLink>}
        {roles.includes('provider') && <NavLink to="/donor" className={sideLink}><Icon d={ICONS.gift} />Donor page</NavLink>}
        {isAdmin && <NavLink to="/facilitate" className={sideLink}><Icon d={ICONS.coordinate} />Facilitate</NavLink>}
      </div>
      <div>
        <p className="overline px-2 pb-1">Tracks</p>
        <div className="space-y-0.5">
          {TRACKS.map((t) => (
            <NavLink key={t.id} to={`/services?track=${t.id}`} className="flex items-center gap-2 rounded-md px-2 py-1 text-sm text-muted transition-colors hover:bg-hover hover:text-ink">
              <span className="text-subtle">›</span>{t.label}
            </NavLink>
          ))}
        </div>
      </div>
      {([['Offerings', OFFERING_TYPES], ['Company listings', LISTING_TYPES]] as const).map(([group, types]) => (
        <div key={group}>
          <p className="overline px-2 pb-1">{group}</p>
          <div className="space-y-0.5">
            {types.map((t) => (
              <NavLink key={t} to={`/services?type=${t}`} className="flex items-center gap-2 rounded-md px-2 py-1 text-sm text-muted transition-colors hover:bg-hover hover:text-ink">
                <span className="h-2 w-2 rounded-full" style={{ background: typeHue(t) }} aria-hidden="true" />
                {SERVICE_TYPE_LABELS[t]}
              </NavLink>
            ))}
          </div>
        </div>
      ))}
    </nav>
  );

  const topLink = ({ isActive }: { isActive: boolean }) =>
    `rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors ${isActive ? 'bg-brand-50 text-brand-800' : 'text-muted hover:bg-hover hover:text-ink'}`;

  return (
    <div className="flex min-h-screen flex-col">
      <div className="sticky top-0 z-40 h-[3px] bg-gradient-to-r from-brand-700 via-[#0b8fb0] to-sun-400" aria-hidden="true" />
      <header className="sticky top-[3px] z-30 flex h-14 items-center gap-2 border-b border-line bg-card/80 px-3 backdrop-blur-md supports-[backdrop-filter]:bg-card/70">
        <button className="btn-subtle h-8 w-8 px-0" aria-label="Toggle sidebar" onClick={() => (window.innerWidth < 768 ? setMobileOpen((v) => !v) : setOpen((v) => !v))}>
          <Icon d="M4 6h16M4 12h16M4 18h16" />
        </button>
        <NavLink to="/" className="mr-2 flex items-center gap-2 font-bold text-ink">
          <Logo />
          <span className="text-[16px] tracking-tight">Bridge</span>
        </NavLink>
        <nav className="hidden items-center gap-1 md:flex">
          <NavLink to="/services" className={topLink}>Services</NavLink>
          {chaptersOn && <NavLink to="/chapters" className={topLink}>Chapters</NavLink>}
          {referralsOn && me && <NavLink to="/referrals" className={topLink}>Referrals</NavLink>}
          {recognitionOn && me && <NavLink to="/recognition" className={topLink}>Recognition</NavLink>}
          {roles.includes('seeker') && <NavLink to="/recipient" className={topLink}>Recipient page</NavLink>}
          {roles.includes('provider') && <NavLink to="/donor" className={topLink}>Donor page</NavLink>}
          {isAdmin && <NavLink to="/facilitate" className={topLink}>Facilitate</NavLink>}
        </nav>
        {roles.includes('provider') && <NavLink to="/donor" className="btn-primary btn-sm ml-1 hidden lg:inline-flex">+ Give something</NavLink>}
        <button onClick={() => setPalette(true)} className="ml-auto hidden h-8 w-64 items-center gap-2 rounded-md border-2 border-line bg-raised px-2 text-sm text-subtle transition-colors hover:bg-hover sm:flex" aria-label="Search (Ctrl+K)">
          <Icon d={ICONS.search} />
          <span className="flex-1 text-left">Search Bridge…</span>
          <kbd className="rounded border border-line bg-card px-1.5 text-[10px] font-semibold">Ctrl K</kbd>
        </button>
        <button onClick={toggle} className="btn-subtle ml-auto h-8 w-8 px-0 sm:ml-1" aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`} title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}>
          <span key={theme} className="animate-pop"><Icon d={theme === 'dark' ? ICONS.sun : ICONS.moon} /></span>
        </button>
        {me ? (
          <div className="flex items-center gap-1">
            <span title={me.email} className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-brand-700 to-[#0b8fb0] text-xs font-bold text-white ring-2 ring-card">
              {initials(me.name ?? me.email)}
            </span>
            <button className="btn-subtle btn-sm" onClick={signOut}>Sign out</button>
          </div>
        ) : (
          <NavLink to="/login" className="btn-primary btn-sm">Sign in</NavLink>
        )}
      </header>

      <div className="flex flex-1">
        {open && <aside className="sticky top-[59px] hidden h-[calc(100vh-59px)] w-60 shrink-0 border-r border-line bg-raised md:block">{sidebar}</aside>}
        {mobileOpen && (
          <div className="fixed inset-0 top-[59px] z-20 md:hidden">
            <div className="absolute inset-0 bg-[#091e427a]" onClick={() => setMobileOpen(false)} />
            <aside className="animate-pop relative h-full w-64 border-r border-line bg-raised">{sidebar}</aside>
          </div>
        )}
        <main className="min-w-0 flex-1">
          <div key={location.pathname} className="animate-page mx-auto w-full max-w-[1140px] px-4 py-6 md:px-10">
            <Outlet />
          </div>
        </main>
      </div>
      {palette && <CommandPalette onClose={() => setPalette(false)} />}
    </div>
  );
}
