import { Badge } from './ui';
import { useI18n } from '../i18n/I18nContext';
import { Smartphone, ShieldCheck } from 'lucide-react';

export function Logo({ size = 32, withText = true }: { size?: number; withText?: boolean }) {
  const { t } = useI18n();
  return (
    <div className="flex items-center gap-2.5">
      <svg width={size} height={size} viewBox="0 0 48 48" className="shrink-0">
        <rect width="48" height="48" rx="11" fill="#16A34A" />
        <rect x="15" y="9" width="18" height="30" rx="4" fill="none" stroke="#fff" strokeWidth="2.5" />
        <circle cx="24" cy="33.5" r="1.8" fill="#fff" />
        <path d="M20 20.5l3 3 6-6.5" fill="none" stroke="#DCFCE7" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {withText && <span className="font-bold text-slate-900 dark:text-white tracking-tight">{t('app.name')}</span>}
    </div>
  );
}

const DEVICE_TONE: Record<string, any> = {
  online: 'green', offline: 'gray', connecting: 'blue', busy: 'amber', error: 'red', unauthorized: 'red', unknown: 'gray',
};
const ACCOUNT_TONE: Record<string, any> = { active: 'green', inactive: 'gray', error: 'red' };
const USER_TONE: Record<string, any> = { active: 'green', locked: 'amber', disabled: 'red' };

export function StatusBadge({ kind, value }: { kind: 'device' | 'account' | 'user'; value: string }) {
  const { t } = useI18n();
  const tone = kind === 'device' ? DEVICE_TONE[value] : kind === 'account' ? ACCOUNT_TONE[value] : USER_TONE[value];
  return (
    <Badge tone={tone ?? 'gray'}>
      <span className="inline-block h-1.5 w-1.5 rounded-full bg-current opacity-70" />
      {t(`status.${value}`)}
    </Badge>
  );
}

export function RoleBadge({ role }: { role: string }) {
  const { t } = useI18n();
  const tone = role === 'super_admin' ? 'green' : role === 'admin' ? 'blue' : 'gray';
  return (
    <Badge tone={tone as any}>
      {role === 'customer' ? <Smartphone className="h-3 w-3" /> : <ShieldCheck className="h-3 w-3" />}
      {t(`role.${role}`)}
    </Badge>
  );
}

export function fmtDate(iso: string | null | undefined, lang: string): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-GB', {
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function PageHeader({ title, desc, action }: { title: string; desc?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">{title}</h1>
        {desc && <p className="text-sm muted mt-1">{desc}</p>}
      </div>
      {action}
    </div>
  );
}
