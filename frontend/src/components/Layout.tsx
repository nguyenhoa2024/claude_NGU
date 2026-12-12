import { ReactNode, useState } from 'react';
import { createPortal } from 'react-dom';
import { NavLink, useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import {
  LayoutDashboard, Smartphone, MonitorSmartphone, KeyRound, Users, ShieldCheck,
  Trash2, ScrollText, Settings, LogOut, Menu, X, Sun, Moon, Languages, Boxes, Package, KeySquare,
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
    <div className="flex h-full min-h-0 flex-col safe-area-bottom">
      <div className="flex h-16 shrink-0 items-center justify-between border-b hairline px-5">
        <Logo />
        <button className="rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-slate-700 lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu">
          <X className="h-5 w-5" />
        </button>
      </div>
      <div className="px-3 pb-1 pt-4 text-xs font-semibold uppercase tracking-wider muted">
        {isCustomer ? t('nav.customerArea') : t('nav.adminArea')}
      </div>
      <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain px-3 pb-4">
        {items.map((i) => (
          <NavLink key={i.to} to={i.to} onClick={() => setOpen(false)} className={({ isActive }) => clsx(
            'relative z-10 cursor-pointer select-none',
            'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
            isActive ? 'bg-primary-light text-primary-800 dark:bg-primary/15 dark:text-green-300' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/60'
          )}>
            {i.icon}<span className="min-w-0 truncate">{i.label}</span>
          </NavLink>
        ))}
      </nav>
      <div className="shrink-0 border-t hairline p-3">
        <NavLink to="/profile" onClick={() => setOpen(false)} className="flex min-w-0 items-center gap-3 rounded-lg px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-700/60">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary text-sm font-semibold text-white">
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
    <div className="min-h-screen w-full min-w-0">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 surface border-r hairline lg:block">{SidebarInner}</aside>

      {open && createPortal(
        <>
          <button
            type="button"
            className="fixed inset-0 cursor-default bg-slate-950/50 backdrop-blur-[1px] lg:hidden"
            style={{ zIndex: 10000, pointerEvents: 'auto' }}
            onClick={() => setOpen(false)}
            aria-label="Close navigation overlay"
          />
          <aside
            className="fixed inset-y-0 left-0 w-[min(18rem,88vw)] surface border-r hairline shadow-2xl lg:hidden"
            style={{ zIndex: 10001, pointerEvents: 'auto', touchAction: 'pan-y' }}
            role="dialog"
            aria-modal="true"
            aria-label={t('nav.adminArea')}
          >
            {SidebarInner}
          </aside>
        </>,
        document.body
      )}

      <div className="min-w-0 lg:pl-64">
        <header className="sticky top-0 z-20 flex h-14 sm:h-16 items-center gap-1.5 sm:gap-3 border-b hairline surface px-2.5 sm:px-4 lg:px-6" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
          <button className="shrink-0 rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-slate-700 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
            <Menu className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1" />
          <button onClick={() => setLang(lang === 'vi' ? 'en' : 'vi')} className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-2 text-xs sm:px-3 sm:text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-700" aria-label="Toggle language">
            <Languages className="h-4 w-4" />{lang.toUpperCase()}
          </button>
          <button onClick={toggle} className="shrink-0 rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-slate-700" aria-label="Toggle theme">
            {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
          </button>
          <button onClick={async () => { await logout(); nav('/login'); }} className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-2 text-xs sm:px-3 sm:text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700">
            <LogOut className="h-4 w-4" /><span className="hidden sm:inline">{t('nav.logout')}</span>
          </button>
        </header>
        <main className="mx-auto w-full min-w-0 max-w-[1400px] p-3 sm:p-4 lg:p-6">{children}</main>
      </div>
    </div>
  );
}
