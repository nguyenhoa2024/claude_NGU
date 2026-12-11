import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend } from 'recharts';
import { Users, KeyRound, Smartphone, Wifi, Plus, List } from 'lucide-react';
import { api } from '../lib/api';
import { Card, CardHeader, Spinner, ErrorState, EmptyState, Button } from '../components/ui';
import { PageHeader, StatusBadge, fmtDate } from '../components/common';
import { useI18n } from '../i18n/I18nContext';
import { useAuth } from '../auth/AuthContext';

const COLORS: Record<string, string> = {
  online: '#16A34A', offline: '#94A3B8', busy: '#F59E0B', error: '#DC2626', connecting: '#2563EB', unauthorized: '#DC2626', unknown: '#CBD5E1',
};

function Stat({ icon, label, value, tone = 'primary' }: { icon: React.ReactNode; label: string; value: number | string; tone?: string }) {
  return (
    <Card className="p-5">
      <div className="flex items-center gap-4">
        <div className={`grid h-11 w-11 place-items-center rounded-lg ${tone === 'primary' ? 'bg-primary-light text-primary-700 dark:bg-primary/15 dark:text-green-300' : 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300'}`}>
          {icon}
        </div>
        <div>
          <p className="text-sm muted">{label}</p>
          <p className="text-2xl font-bold">{value}</p>
        </div>
      </div>
    </Card>
  );
}

export default function Dashboard() {
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ['dashboard'], queryFn: () => api.get('/dashboard') });

  if (isLoading) return <Spinner label={t('common.loading')} />;
  if (isError || !data) return <ErrorState message={t('common.error')} onRetry={() => refetch()} retryLabel={t('common.retry')} />;

  if (data.scope === 'customer') {
    return (
      <div>
        <PageHeader title={t('nav.dashboard')} desc={`${user?.displayName || user?.username}`} />
        <div className="grid gap-4 sm:grid-cols-2 max-w-2xl">
          <Stat icon={<KeyRound className="h-5 w-5" />} label={t('dash.accounts')} value={data.totals.accounts} />
          <Stat icon={<Smartphone className="h-5 w-5" />} label={t('dash.devices')} value={data.totals.devices} tone="slate" />
        </div>
        <div className="grid gap-4 lg:grid-cols-2 mt-4">
          <Card>
            <CardHeader title={t('dash.recentAccounts')} />
            {data.recentAccounts?.length ? (
              <ul className="divide-y hairline">
                {data.recentAccounts.map((a: any) => (
                  <li key={a.id} className="flex items-center justify-between px-5 py-3">
                    <span className="font-medium">{a.uid}</span>
                    <StatusBadge kind="account" value={a.status} />
                  </li>
                ))}
              </ul>
            ) : <EmptyState title={t('common.empty')} />}
          </Card>
          <Card>
            <CardHeader title={t('dash.quickActions')} />
            <div className="p-5 flex flex-wrap gap-3">
              <Link to="/accounts"><Button icon={<Plus className="h-4 w-4" />}>{t('acc.addSingle')}</Button></Link>
              <Link to="/accounts"><Button variant="outline" icon={<List className="h-4 w-4" />}>{t('nav.myAccounts')}</Button></Link>
            </div>
          </Card>
        </div>
      </div>
    );
  }

  const pie = Object.entries(data.deviceStatus || {}).map(([k, v]) => ({ name: t(`status.${k}`), key: k, value: v as number }));

  return (
    <div>
      <PageHeader title={t('nav.dashboard')} desc={t('login.subtitle')} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat icon={<Users className="h-5 w-5" />} label={t('dash.users')} value={data.totals.users} />
        <Stat icon={<KeyRound className="h-5 w-5" />} label={t('dash.accounts')} value={data.totals.accounts} />
        <Stat icon={<Smartphone className="h-5 w-5" />} label={t('dash.devices')} value={data.totals.devices} tone="slate" />
        <Stat icon={<Wifi className="h-5 w-5" />} label={t('dash.online')} value={data.totals.online} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3 mt-4">
        <Card className="lg:col-span-1">
          <CardHeader title={t('dash.deviceStatus')} />
          <div className="p-5">
            {pie.length === 0 || pie.every((p) => p.value === 0) ? (
              <EmptyState title={t('common.empty')} hint={t('common.notAvailable')} />
            ) : (
              <ResponsiveContainer width="100%" height={240}>
                <PieChart>
                  <Pie data={pie} dataKey="value" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={2}>
                    {pie.map((p) => <Cell key={p.key} fill={COLORS[p.key] ?? '#CBD5E1'} />)}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>

        <Card className="lg:col-span-1">
          <CardHeader title={t('dash.recentDevices')} />
          {data.recentDevices?.length ? (
            <ul className="divide-y hairline">
              {data.recentDevices.map((d: any) => (
                <li key={d.id} className="flex items-center justify-between px-5 py-3">
                  <div className="min-w-0">
                    <p className="font-medium truncate">{d.name || d.deviceUid}</p>
                    <p className="text-xs muted">{fmtDate(d.lastSeenAt, lang)}</p>
                  </div>
                  <StatusBadge kind="device" value={d.status} />
                </li>
              ))}
            </ul>
          ) : <EmptyState title={t('common.empty')} />}
        </Card>

        <Card className="lg:col-span-1">
          <CardHeader title={t('dash.recentActivity')} />
          {data.recentActivity?.length ? (
            <ul className="divide-y hairline">
              {data.recentActivity.map((a: any, i: number) => (
                <li key={i} className="px-5 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-sm truncate">{a.action}</span>
                    <span className="text-xs muted">{a.actor ?? '—'}</span>
                  </div>
                  <p className="text-xs muted mt-0.5">{fmtDate(a.at, lang)}</p>
                </li>
              ))}
            </ul>
          ) : <EmptyState title={t('common.empty')} />}
        </Card>
      </div>
    </div>
  );
}
