import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Database, Smartphone, CheckCircle2, XCircle } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { Card, CardHeader, Button, Input, Select, Field, Spinner, useToast, Badge } from '../components/ui';
import { PageHeader } from '../components/common';
import { useI18n } from '../i18n/I18nContext';
import { useAuth } from '../auth/AuthContext';

export default function SettingsPage() {
  const { t } = useI18n();
  const { can } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();

  const { data, isLoading } = useQuery<any>({ queryKey: ['settings'], queryFn: () => api.get('/settings') });
  const { data: sys } = useQuery<any>({ queryKey: ['sysstatus'], queryFn: () => api.get('/settings/system-status') });
  const [form, setForm] = useState<any>(null);
  useEffect(() => { if (data?.settings && !form) setForm(data.settings); }, [data]);

  const save = useMutation({
    mutationFn: () => api.put('/settings', {
      productName: form.productName,
      defaultLocale: form.defaultLocale,
      timezone: form.timezone,
      sessionTimeoutHours: Number(form.sessionTimeoutHours),
    }),
    onSuccess: () => { toast.push('success', t('common.save') + ' ✓'); qc.invalidateQueries({ queryKey: ['settings'] }); },
    onError: (e) => toast.push('error', e instanceof ApiError ? e.message : t('common.error')),
  });

  if (isLoading || !form) return <Spinner />;

  return (
    <div>
      <PageHeader title={t('nav.settings')} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title={t('set.general')} />
          <div className="p-5 space-y-4">
            <Field label={t('set.productName')}><Input value={form.productName} onChange={(e) => setForm({ ...form, productName: e.target.value })} disabled={!can('settings.update')} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t('set.defaultLocale')}>
                <Select value={form.defaultLocale} onChange={(e) => setForm({ ...form, defaultLocale: e.target.value })} disabled={!can('settings.update')}>
                  <option value="vi">Tiếng Việt</option><option value="en">English</option>
                </Select>
              </Field>
              <Field label={t('set.sessionTimeout')}><Input type="number" min={1} max={168} value={form.sessionTimeoutHours} onChange={(e) => setForm({ ...form, sessionTimeoutHours: e.target.value })} disabled={!can('settings.update')} /></Field>
            </div>
            <Field label={t('set.timezone')}><Input value={form.timezone} onChange={(e) => setForm({ ...form, timezone: e.target.value })} disabled={!can('settings.update')} /></Field>
            {can('settings.update') && <Button loading={save.isPending} onClick={() => save.mutate()}>{t('common.save')}</Button>}
          </div>
        </Card>

        <Card>
          <CardHeader title={t('set.system')} />
          <div className="p-5 space-y-4">
            <div className="flex items-center justify-between rounded-lg surface-2 px-4 py-3">
              <div className="flex items-center gap-3"><Database className="h-5 w-5 text-slate-500" /><span className="font-medium">{t('set.database')}</span></div>
              {sys?.database?.ok ? <Badge tone="green"><CheckCircle2 className="h-3 w-3" />{sys.database.kind}</Badge> : <Badge tone="red"><XCircle className="h-3 w-3" />offline</Badge>}
            </div>
            <div className="rounded-lg surface-2 px-4 py-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3"><Smartphone className="h-5 w-5 text-slate-500" /><span className="font-medium">{t('set.xxtouch')}</span></div>
                {sys?.xxtouch?.verified ? <Badge tone="green">verified</Badge> : <Badge tone="amber">not verified</Badge>}
              </div>
              {sys?.xxtouch?.note && <p className="text-xs muted mt-2">{sys.xxtouch.note}</p>}
            </div>
            {sys && <p className="text-xs muted">uptime: {Math.floor(sys.uptimeSeconds / 60)}m · rss: {Math.round(sys.memory / 1048576)}MB</p>}
          </div>
        </Card>
      </div>
    </div>
  );
}
