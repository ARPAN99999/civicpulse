import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { ArrowRight, LayoutDashboard, Menu, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import Logo from '../ui/Logo.jsx';
import { buttonStyles } from '../ui/Button.jsx';

const NAV_LINKS = [
  { to: '/', label: 'Home', end: true },
  { to: '/about', label: 'About' },
  { to: '/how-it-works', label: 'How it works' },
  { to: '/map', label: 'Public map' },
];

function navLinkClass({ isActive }) {
  return `rounded-lg px-3 py-2 text-sm font-medium transition ${
    isActive ? 'bg-brand-50 text-brand-800' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
  }`;
}

export default function PublicLayout() {
  const { user } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-brand-700 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-40 border-b border-slate-200/70 bg-white/90 backdrop-blur">
        <div className="container-page flex h-16 items-center justify-between gap-4">
          <Logo />
          <nav className="hidden items-center gap-1 md:flex" aria-label="Main navigation">
            {NAV_LINKS.map((link) => (
              <NavLink key={link.to} to={link.to} end={link.end} className={navLinkClass}>
                {link.label}
              </NavLink>
            ))}
          </nav>
          <div className="hidden items-center gap-2 md:flex">
            {user ? (
              <Link to="/app" className={buttonStyles({ variant: 'primary', size: 'sm' })}>
                <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
                Dashboard
              </Link>
            ) : (
              <>
                <Link to="/login" className={buttonStyles({ variant: 'ghost', size: 'sm' })}>
                  Sign in
                </Link>
                <Link to="/register" className={buttonStyles({ variant: 'primary', size: 'sm' })}>
                  Report an issue
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </>
            )}
          </div>
          <button
            type="button"
            className="inline-flex items-center justify-center rounded-lg p-2 text-slate-600 transition hover:bg-slate-100 md:hidden"
            onClick={() => setMobileOpen((open) => !open)}
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav"
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
        {mobileOpen && (
          <div id="mobile-nav" className="border-t border-slate-200 bg-white px-4 py-4 md:hidden">
            <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
              {NAV_LINKS.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  end={link.end}
                  className={({ isActive }) =>
                    `rounded-lg px-3 py-2.5 text-sm font-medium ${
                      isActive ? 'bg-brand-50 text-brand-800' : 'text-slate-700 hover:bg-slate-100'
                    }`
                  }
                >
                  {link.label}
                </NavLink>
              ))}
            </nav>
            <div className="mt-4 flex flex-col gap-2 border-t border-slate-100 pt-4">
              {user ? (
                <Link
                  to="/app"
                  className={buttonStyles({ variant: 'primary', size: 'md', fullWidth: true })}
                >
                  <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
                  Open dashboard
                </Link>
              ) : (
                <>
                  <Link
                    to="/login"
                    className={buttonStyles({ variant: 'outline', size: 'md', fullWidth: true })}
                  >
                    Sign in
                  </Link>
                  <Link
                    to="/register"
                    className={buttonStyles({ variant: 'primary', size: 'md', fullWidth: true })}
                  >
                    Report an issue
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      <main id="main-content" className="flex-1">
        <Outlet />
      </main>

      <footer className="bg-slate-950 text-slate-300">
        <div className="container-page grid gap-10 py-12 md:grid-cols-12">
          <div className="md:col-span-5">
            <Logo light />
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-400">
              CivicPulse helps residents report local civic issues and gives authorities a clear,
              accountable workflow to resolve them — from report to verified fix.
            </p>
            <p className="mt-4 text-xs text-slate-500">
              Public complaint data is shown without reporter identities.
            </p>
          </div>
          <div className="md:col-span-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Explore</h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link to="/map" className="transition hover:text-white">
                  Public complaint map
                </Link>
              </li>
              <li>
                <Link to="/how-it-works" className="transition hover:text-white">
                  How it works
                </Link>
              </li>
              <li>
                <Link to="/about" className="transition hover:text-white">
                  About CivicPulse
                </Link>
              </li>
            </ul>
          </div>
          <div className="md:col-span-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Get started
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link to={user ? '/app/complaints/new' : '/register'} className="transition hover:text-white">
                  Report a civic issue
                </Link>
              </li>
              <li>
                <Link to={user ? '/app' : '/login'} className="transition hover:text-white">
                  {user ? 'Open your dashboard' : 'Sign in to your account'}
                </Link>
              </li>
              <li className="pt-1 text-xs leading-relaxed text-slate-500">
                Authority officers and administrators are onboarded by a CivicPulse administrator.
              </li>
            </ul>
          </div>
        </div>
        <div className="border-t border-slate-800">
          <div className="container-page flex flex-col items-start justify-between gap-2 py-5 text-xs text-slate-500 sm:flex-row sm:items-center">
            <p>© {new Date().getFullYear()} CivicPulse. Built for transparent local governance.</p>
            <p>Django REST · React · Leaflet / OpenStreetMap · MQTT</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
