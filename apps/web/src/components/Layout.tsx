/**
 * App shell. U7 (group review): a simple top menu for everyone (Home, About, Services, Opportunities, Mentors,
 * Chapters), a footer (About, Contact, Privacy, Terms), and the left sidebar only for signed-in people (their
 * workspace). On small screens the menu button opens the same links in a drawer.
 * Module pages (v3) appear in the navigation only when /api/meta lists the module.
 * @feature U1 U3 U5 U7 PL2 HL1
 */
import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { api, homeFor, useMe, useModule } from '../api';
import { useTheme } from '../lib/theme';
import { CommandPalette } from './CommandPalette';
import { HelpButton, HelpDrawer, HelpProvider } from '../modules/help/HelpDrawer';
import { ICONS, Icon, initials } from './ui';

/** Brand mark (public/logo-mark.svg: the logo card without its wordmark; the full logo is public/logo.svg). */
function Logo() {
  return <img src="/logo-mark.svg" alt="" className="h-8 w-auto drop-shadow-sm" width={34} height={32} />;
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

  /** The public menu (U7), shared by the top bar and the small-screen drawer. */
  const explore = [
    { to: '/', label: 'Home', icon: ICONS.home, end: true },
    { to: '/about', label: 'About', icon: ICONS.globe },
    { to: '/services', label: 'Services', icon: ICONS.services },
    { to: '/opportunities', label: 'Opportunities', icon: ICONS.briefcase },
    { to: '/mentors', label: 'Mentors', icon: ICONS.users },
    ...(chaptersOn ? [{ to: '/chapters', label: 'Chapters', icon: ICONS.circles }] : []),
  ];

  const sidebar = (
    <nav className="flex h-full flex-col gap-5 overflow-y-auto px-3 py-4">
      {me && (
        <div>
          <p className="overline px-2 pb-1">My Bridge</p>
          <div className="space-y-0.5 pl-1">
            {roles.includes('seeker') && <NavLink to="/recipient" className={sideLink}><Icon d={ICONS.hand} />Job seeker page</NavLink>}
            {roles.includes('provider') && <NavLink to="/donor" className={sideLink}><Icon d={ICONS.gift} />Opportunity provider page</NavLink>}
            {referralsOn && <NavLink to="/referrals" className={sideLink}><Icon d={ICONS.route} />Referrals</NavLink>}
            {recognitionOn && <NavLink to="/recognition" className={sideLink}><Icon d={ICONS.spark} />Recognition</NavLink>}
            {isAdmin && <NavLink to="/facilitate" className={sideLink}><Icon d={ICONS.coordinate} />Facilitate</NavLink>}
          </div>
        </div>
      )}
      <div>
        <p className="overline px-2 pb-1">Explore</p>
        <div className="space-y-0.5 pl-1">
          {explore.map((l) => <NavLink key={l.to} to={l.to} end={l.end} className={sideLink}><Icon d={l.icon} />{l.label}</NavLink>)}
        </div>
      </div>
      <div>
        <p className="overline px-2 pb-1">Bridge</p>
        <div className="space-y-0.5 pl-1">
          <NavLink to="/contact" className={sideLink}>Register or contact</NavLink>
          <NavLink to="/privacy" className={sideLink}>Privacy</NavLink>
          <NavLink to="/terms" className={sideLink}>Terms</NavLink>
        </div>
      </div>
    </nav>
  );

  const topLink = ({ isActive }: { isActive: boolean }) =>
    `rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors ${isActive ? 'bg-brand-50 text-brand-800' : 'text-muted hover:bg-hover hover:text-ink'}`;

  return (
    <HelpProvider>
    <div className="flex min-h-screen flex-col">
      <div className="sticky top-0 z-40 h-[3px] bg-gradient-to-r from-brand-700 via-[#0b8fb0] to-sun-400" aria-hidden="true" />
      <header className="sticky top-[3px] z-30 flex h-14 items-center gap-2 border-b border-line bg-card/80 px-3 backdrop-blur-md supports-[backdrop-filter]:bg-card/70">
        {/* Small screens: the menu drawer (everyone). Large screens: the signed-in sidebar. */}
        <button className={`btn-subtle h-8 w-8 px-0 ${me ? '' : 'lg:hidden'}`} aria-label="Menu" onClick={() => (window.innerWidth < 1024 ? setMobileOpen((v) => !v) : setOpen((v) => !v))}>
          <Icon d="M4 6h16M4 12h16M4 18h16" />
        </button>
        <NavLink to="/" className="mr-2 flex items-center gap-2 font-bold text-ink">
          <Logo />
          <span className="text-[16px] tracking-tight">Bridge</span>
        </NavLink>
        <nav className="hidden items-center gap-0.5 lg:flex">
          {explore.filter((l) => l.to !== '/').map((l) => <NavLink key={l.to} to={l.to} className={topLink}>{l.label}</NavLink>)}
          {me && <NavLink to={homeFor(me)} className={topLink}>My page</NavLink>}
          {isAdmin && <NavLink to="/facilitate" className={topLink}>Facilitate</NavLink>}
        </nav>
        {roles.includes('provider') && <NavLink to="/donor" className="btn-primary btn-sm ml-1 hidden xl:inline-flex">+ Offer an opportunity</NavLink>}
        <button onClick={() => setPalette(true)} className="ml-auto hidden h-8 w-48 items-center gap-2 xl:w-56 rounded-md border-2 border-line bg-raised px-2 text-sm text-subtle transition-colors hover:bg-hover sm:flex" aria-label="Search (Ctrl+K)">
          <Icon d={ICONS.search} />
          <span className="flex-1 text-left">Search Bridge…</span>
          <kbd className="rounded border border-line bg-card px-1.5 text-[10px] font-semibold">Ctrl K</kbd>
        </button>
        <span className="ml-auto sm:ml-1"><HelpButton /></span>
        <button onClick={toggle} className="btn-subtle h-8 w-8 px-0 sm:ml-1" aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`} title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}>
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
          <NavLink to="/login" className="btn-primary btn-sm">Register or sign in</NavLink>
        )}
      </header>

      <div className="flex flex-1">
        {me && open && <aside className="sticky top-[59px] hidden h-[calc(100vh-59px)] w-56 shrink-0 border-r border-line bg-raised lg:block">{sidebar}</aside>}
        {mobileOpen && (
          <div className="fixed inset-0 top-[59px] z-20 lg:hidden">
            <div className="absolute inset-0 bg-[#091e427a]" onClick={() => setMobileOpen(false)} />
            <aside className="animate-pop relative h-full w-64 border-r border-line bg-raised">{sidebar}</aside>
          </div>
        )}
        <main className="min-w-0 flex-1">
          <div key={location.pathname} className="animate-page mx-auto w-full max-w-[1140px] px-4 py-6 md:px-10">
            <Outlet />
          </div>
          <footer className="mx-auto mt-10 w-full max-w-[1140px] border-t border-line px-4 py-6 text-sm text-muted md:px-10">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
              <span className="font-semibold text-ink">Bridge</span>
              <NavLink to="/about" className="hover:text-ink">About</NavLink>
              <NavLink to="/contact" className="hover:text-ink">Register or contact</NavLink>
              <NavLink to="/privacy" className="hover:text-ink">Privacy</NavLink>
              <NavLink to="/terms" className="hover:text-ink">Terms</NavLink>
              <span className="ml-auto text-xs text-subtle">Free to use · no ads · no tracking</span>
            </div>
          </footer>
        </main>
      </div>
      {palette && <CommandPalette onClose={() => setPalette(false)} />}
      <HelpDrawer />
    </div>
    </HelpProvider>
  );
}
