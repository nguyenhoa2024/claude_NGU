import { ReactNode, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import {
  LayoutDashboard, Smartphone, MonitorSmartphone, KeyRound, Users, ShieldCheck,
  Trash2, ScrollText, Settings, User, LogOut, Menu, X, Sun, Moon, Languages, Boxes, Package, KeySquare,
} from 'lucide-react';
import { Logo } from './common';
import { useAuth } from '../auth/AuthContext';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';

interface NavItem { to: string; label: string; icon: ReactNode; perm?: string; }

export function AppLayout({ children }: { children: ReactNode }) {
  const { user, logout, can } = useAuth();
  const { theme, toggle } = useTheme();
  const { lang, setLang, t } = useI18n();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);

  const isCustomer = user?.role === 'customer';

  const adminNav: NavItem[] = [
    { to: '/dashboard', label: t('nav.dashboard'), icon: <LayoutDashboard className="h-5 w-5" /> },
    { to: '/devices', label: t('nav.devices'), icon: <Smartphone className="h-5 w-5" />, perm: 'devices.view' },
    { to: '/device-groups', label: t('nav.deviceGroups'), icon: <Boxes className="h-5 w-5" />, perm: 'devices.view' },
    { to: '/live-screen', label: t('nav.liveScreen'), icon: <MonitorSmartphone className="h-5 w-5" />, perm: 'live_screen.view' },
    { to: '/accounts', label: t('nav.accounts'), icon: <KeyRound className="h-5 w-5" />, perm: 'accounts.view' },
    { to: '/trash', label: t('nav.trash'), icon: <Trash2 className="h-5 w-5" />, perm: 'accounts.restore' },
    { to: '/users', label: t('nav.users'), icon: <Users className="h-5 w-5" />, perm: 'users.view' },
    { to: '/roles', label: t('nav.roles'), icon: <ShieldCheck className="h-5 w-5" />, perm: 'roles.view' },
    { to: '/packages', label: t('nav.packages'), icon: <Package className="h-5 w-5" />, perm: 'packages.view' },
    { to: '/activator', label: t('nav.activator'), icon: <KeySquare className="h-5 w-5" />, perm: 'licenses.view' },
    { to: '/logs', label: t('nav.logs'), icon: <ScrollText className="h-5 w-5" />, perm: 'logs.view_activity' },
    { to: '/settings', label: t('nav.settings'), icon: <Settings className="h-5 w-5" />, perm: 'settings.view' },
  ];

  const customerNav: NavItem[] = [
    { to: '/dashboard', label: t('nav.dashboard'), icon: <LayoutDashboard className="h-5 w-5" /> },
    { to: '/my-devices', label: t('nav.myDevices'), icon: <Smartphone className="h-5 w-5" />, perm: 'devices.view' },
    { to: '/accounts', label: t('nav.myAccounts'), icon: <KeyRound className="h-5 w-5" /> },
  ];

  const items = (isCustomer ? customerNav : adminNav).filter((i) => !i.perm || can(i.perm));

  const SidebarInner = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-5 h-16 border-b hairline">
        <Logo />
        <button className="lg:hidden rounded-lg p-1.5 hover:bg-slate-100 dark:hover:bg-slate-700" onClick={() => setOpen(false)} aria-label="Close menu">
          <X className="h-5 w-5" />
        </button>
      </div>
      <div className="px-3 pt-4 pb-1 text-xs font-semibold uppercase tracking-wider muted">
        {isCustomer ? t('nav.customerArea') : t('nav.adminArea')}
      </div>
      <nav className="flex-1 overflow-y-auto px-3 pb-4 space-y-1">
        {items.map((i) => (
          <NavLink
            key={i.to}
            to={i.to}
            onClick={() => setOpen(false)}
            className={({ isActive }) =>
              clsx(
                'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-primary-light text-primary-800 dark:bg-primary/15 dark:text-green-300'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/60'
              )
            }
          >
            {i.icon}
            {i.label}
          </NavLink>
        ))}
      </nav>
      <div className="border-t hairline p-3">
        <NavLink to="/profile" onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-lg px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-700/60">
          <div className="grid h-9 w-9 place-items-center rounded-full bg-primary text-white text-sm font-semibold">
            {user?.displayName?.[0]?.toUpperCase() ?? user?.username?.[0]?.toUpperCase()}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{user?.displayName || user?.username}</p>
            <p className="truncate text-xs muted">@{user?.username}</p>
          </div>
        </NavLink>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen">
      {/* Desktop sidebar */}
      <aside className="hidden lg:block fixed inset-y-0 left-0 w-64 surface border-r hairline z-30">{SidebarInner}</aside>

      {/* Mobile drawer */}
      {open && (
        <>
          <div className="lg:hidden fixed inset-0 bg-slate-900/50 z-40" onClick={() => setOpen(false)} />
          <aside className="lg:hidden fixed inset-y-0 left-0 w-72 surface border-r hairline z-50">{SidebarInner}</aside>
        </>
      )}

      <div className="lg:pl-64">
        {/* Header */}
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b hairline surface px-4 lg:px-6">
          <button className="lg:hidden rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-slate-700" onClick={() => setOpen(true)} aria-label="Open menu">
            <Menu className="h-5 w-5" />
          </button>
          <div className="flex-1" />
          <button onClick={() => setLang(lang === 'vi' ? 'en' : 'vi')} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-700" aria-label="Toggle language">
            <Languages className="h-4 w-4" /> {lang.toUpperCase()}
          </button>
          <button onClick={toggle} className="rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-slate-700" aria-label="Toggle theme">
            {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
          </button>
          <button
            onClick={async () => { await logout(); nav('/login'); }}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"
          >
            <LogOut className="h-4 w-4" /> <span className="hidden sm:inline">{t('nav.logout')}</span>
          </button>
        </header>

        <main className="p-4 lg:p-6 max-w-[1400px] mx-auto">{children}</main>
      </div>
    </div>
  );
}
