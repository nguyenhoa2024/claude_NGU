import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { api } from '../lib/api';
import { Card, Input, Select, Spinner, ErrorState, EmptyState, Pagination, Badge } from '../components/ui';
import { PageHeader, fmtDate } from '../components/common';
import { useI18n } from '../i18n/I18nContext';

export default function Logs() {
  const { t, lang } = useI18n();
  const [page, setPage] = useState(1);
  const [category, setCategory] = useState('');
  const [action, setAction] = useState('');

  const { data, isLoading, isError, refetch } = useQuery<any>({
    queryKey: ['logs', page, category, action],
    queryFn: () => api.get(`/audit?page=${page}&pageSize=30&category=${category}&action=${encodeURIComponent(action)}`),
  });

  const tone = (r: string) => (r === 'denied' ? 'red' : r === 'error' ? 'amber' : 'green');

  return (
    <div>
      <PageHeader title={t('nav.logs')} />
      <Card className="mb-4 p-4">
        <div className="flex flex-wrap gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input className="pl-9" placeholder={t('logs.action')} value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }} />
          </div>
          <Select value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }}>
            <option value="">{t('common.all')} · {t('logs.category')}</option>
            <option value="activity">activity</option>
            <option value="audit">audit</option>
            <option value="security">security</option>
          </Select>
        </div>
      </Card>
      <Card>
        {isLoading ? <Spinner /> :
         isError ? <ErrorState message={t('common.error')} onRetry={() => refetch()} /> :
         !data.items.length ? <EmptyState title={t('common.empty')} /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b hairline text-left muted">
                <th className="px-5 py-3 font-medium">{t('logs.time')}</th>
                <th className="px-5 py-3 font-medium">{t('logs.actor')}</th>
                <th className="px-5 py-3 font-medium">{t('logs.action')}</th>
                <th className="px-5 py-3 font-medium">{t('logs.resource')}</th>
                <th className="px-5 py-3 font-medium">{t('logs.result')}</th>
                <th className="px-5 py-3 font-medium">{t('logs.category')}</th>
              </tr></thead>
              <tbody className="divide-y hairline">
                {data.items.map((l: any) => (
                  <tr key={l.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-5 py-2.5 muted text-xs whitespace-nowrap">{fmtDate(l.at, lang)}</td>
                    <td className="px-5 py-2.5">{l.actor ?? '—'}</td>
                    <td className="px-5 py-2.5 font-mono text-xs">{l.action}</td>
                    <td className="px-5 py-2.5 muted text-xs">{l.resourceType ?? '—'}</td>
                    <td className="px-5 py-2.5"><Badge tone={tone(l.result) as any}>{l.result}</Badge></td>
                    <td className="px-5 py-2.5"><Badge tone="gray">{l.category}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && <Pagination page={page} pageSize={30} total={data.total} onPage={setPage} />}
      </Card>
    </div>
  );
}
