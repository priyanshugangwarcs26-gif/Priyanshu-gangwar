import { useState } from 'react';
import { LogOut, Menu, X } from 'lucide-react';
import type { User } from '../types';
import { Link, useRouter } from './Router';
import { BrandLogo } from './BrandLogo';

interface NavbarProps {
  user: User;
  universityName: string;
  onLogout: () => Promise<void>;
}

export function Navbar({ user, universityName, onLogout }: NavbarProps) {
  const { path } = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const navItems = [
    { to: '/', label: 'Events', active: path === '/' || path.startsWith('/events/') },
    {
      to: '/my-registrations',
      label: 'My Registrations',
      active: path === '/my-registrations',
    },
    {
      to: '/organizer',
      label: 'Organizer Console',
      active: path === '/organizer',
    },
  ];

  const userSummary = `${user.name} · ${user.roll_no} · ${universityName}`;

  const handleLogoutClick = async () => {
    setLoggingOut(true);
    try {
      await onLogout();
    } finally {
      setLoggingOut(false);
      setMobileOpen(false);
    }
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:gap-8">
        {/* Zone 1: Brand Mark + Single-line Wordmark */}
        <Link to="/" aria-label="CampusPulse Home" className="shrink-0">
          <BrandLogo />
        </Link>

        {/* Zone 2: Concise single-line navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-6 md:flex"
        >
          {navItems.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className={`border-b-2 py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                item.active
                  ? 'border-indigo-700 text-indigo-700'
                  : 'border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900'
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        {/* Zone 3: User identity + Logout action */}
        <div className="hidden items-center gap-3 md:flex shrink-0">
          <span
            title={userSummary}
            className="max-w-[240px] truncate text-xs font-medium text-slate-600 lg:max-w-[340px]"
          >
            {userSummary}
          </span>
          <button
            type="button"
            onClick={handleLogoutClick}
            disabled={loggingOut}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            {loggingOut ? 'Signing out…' : 'Logout'}
          </button>
        </div>

        {/* Mobile menu button */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 md:hidden"
        >
          {mobileOpen ? (
            <X className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Menu className="h-5 w-5" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Mobile navigation drawer */}
      {mobileOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-4 md:hidden">
          <div className="mb-3 border-b border-slate-100 pb-3">
            <p className="text-sm font-semibold text-slate-900">{user.name}</p>
            <p className="mt-0.5 text-xs text-slate-600">
              <span className="font-mono">{user.roll_no}</span> · {universityName}
            </p>
          </div>

          <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
            {navItems.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={`flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium transition-colors ${
                  item.active
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <button
            type="button"
            onClick={handleLogoutClick}
            disabled={loggingOut}
            className="mt-3 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            {loggingOut ? 'Signing out…' : 'Logout'}
          </button>
        </div>
      )}
    </header>
  );
}
