import { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Building2,
  ClipboardList,
  Cpu,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  PlusCircle,
  Tags,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { ROLE_LABELS } from '../../lib/constants.js';
import { initials } from '../../lib/format.js';
import Logo, { LogoMark } from '../ui/Logo.jsx';
import { buttonStyles } from '../ui/Button.jsx';
import NotificationBell from './NotificationBell.jsx';

const ROLE_NAV = {
  CITIZEN: [
    { to: '/app', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/app/complaints/new', label: 'Report an issue', icon: PlusCircle },
    { to: '/app/complaints', label: 'My complaints', icon: FileText },
    { to: '/app/notifications', label: 'Notifications', icon: Bell },
    { to: '/app/profile', label: 'Profile', icon: UserRound },
  ],
  AUTHORITY: [
    { to: '/app', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/app/complaints', label: 'Complaint queue', icon: ClipboardList },
    { to: '/app/notifications', label: 'Notifications', icon: Bell },
    { to: '/app/profile', label: 'Profile', icon: UserRound },
  ],
  ADMIN: [
    { to: '/app', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/app/complaints', label: 'All complaints', icon: ClipboardList },
    { to: '/app/notifications', label: 'Notifications', icon: Bell },
    { to: '/app/profile', label: 'Profile', icon: UserRound },
  ],
};

const ADMIN_NAV = [
  { to: '/app/admin/departments', label: 'Departments', icon: Building2 },
  { to: '/app/admin/users', label: 'Users & officers', icon: Users },
  { to: '/app/admin/categories', label: 'Categories', icon: Tags },
  { to: '/app/admin/iot', label: 'IoT devices', icon: Cpu },
];

function SidebarLink({ item, onNavigate }) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      className={({ isActive }) =>
        `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
          isActive
            ? 'bg-brand-700 text-white shadow-sm'
            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
        }`
      }
    >
      <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
      {item.label}
    </NavLink>
  );
}

export default function DashboardLayout() {
  const { user, logout } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  const navItems = useMemo(() => ROLE_NAV[user?.role] || ROLE_NAV.CITIZEN, [user?.role]);
  const displayName = user?.full_name || user?.email || '';
  const roleLabel = ROLE_LABELS[user?.role] || user?.role;

  const handleLogout = async () => {
    await logout();
    toast.success('You have been signed out.');
    navigate('/');
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Mobile backdrop */}
      {sidebarOpen && (
        <button
          type="button"
          className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-[2px] lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close navigation"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:w-64 lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
        aria-label="Sidebar navigation"
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-100 px-4">
          <Logo compact to="/" />
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-4 pt-4">
          <div className="rounded-xl bg-gradient-to-br from-brand-50 to-slate-50 px-3.5 py-3 ring-1 ring-brand-100">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-700">
              Signed in as
            </p>
            <p className="mt-0.5 truncate text-sm font-semibold text-slate-900">{displayName}</p>
            <p className="truncate text-xs text-slate-500">
              {roleLabel}
              {user?.department_name ? ` · ${user.department_name}` : ''}
            </p>
          </div>
        </div>

        <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4" aria-label="Workspace navigation">
          <div className="space-y-1">
            <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Workspace
            </p>
            {navItems.map((item) => (
              <SidebarLink key={item.to} item={item} onNavigate={() => setSidebarOpen(false)} />
            ))}
          </div>
          {user?.role === 'ADMIN' && (
            <div className="space-y-1">
              <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Administration
              </p>
              {ADMIN_NAV.map((item) => (
                <SidebarLink key={item.to} item={item} onNavigate={() => setSidebarOpen(false)} />
              ))}
            </div>
          )}
        </nav>

        <div className="border-t border-slate-100 p-3">
          <div className="flex items-center gap-3 rounded-xl px-2 py-2">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-800">
              {initials(displayName, user?.email)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-slate-900">{displayName}</p>
              <p className="truncate text-xs text-slate-500">{user?.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-1 flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-rose-50 hover:text-rose-700"
          >
            <LogOut className="h-[18px] w-[18px]" aria-hidden="true" />
            Sign out
          </button>
        </div>
      </aside>

      {/* Main column */}
      <div className="flex min-h-screen flex-col lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-2 text-slate-600 transition hover:bg-slate-100 lg:hidden"
              aria-label="Open navigation"
              aria-expanded={sidebarOpen}
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden items-center gap-2 text-sm text-slate-500 sm:flex">
              <LogoMark className="h-7 w-7 lg:hidden" />
              <span className="font-medium text-slate-700">CivicPulse workspace</span>
              <span className="text-slate-300">/</span>
              <span>{roleLabel}</span>
            </div>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-3">
            {user?.role !== 'AUTHORITY' && (
              <Link
                to="/app/complaints/new"
                className={buttonStyles({ variant: 'primary', size: 'sm', className: 'hidden sm:inline-flex' })}
              >
                <PlusCircle className="h-4 w-4" aria-hidden="true" />
                Report an issue
              </Link>
            )}
            <NotificationBell />
            <Link
              to="/app/profile"
              className="flex items-center gap-2 rounded-full p-1 pr-2 transition hover:bg-slate-100"
              aria-label="Open profile"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-800">
                {initials(displayName, user?.email)}
              </span>
              <span className="hidden max-w-[9rem] truncate text-sm font-medium text-slate-700 md:block">
                {displayName}
              </span>
            </Link>
          </div>
        </header>

        <main className="flex-1">
          <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
