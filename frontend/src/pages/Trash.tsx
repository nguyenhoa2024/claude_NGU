import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { RotateCcw, Trash2 } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { Account, Paged } from '../lib/types';
import { Card, Button, Spinner, ErrorState, EmptyState, Pagination, useToast } from '../components/ui';
import { PageHeader, fmtDate } from '../components/common';
import { useI18n } from '../i18n/I18nContext';
import { useAuth } from '../auth/AuthContext';

export default function Trash() {
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const [page, setPage] = useState(1);

  const { data, isLoading, isError, refetch } = useQuery<Paged<Account>>({
    queryKey: ['trash', page],
    queryFn: () => api.get(`/accounts?trashed=true&page=${page}&pageSize=20`),
  });

  const restore = useMutation({
    mutationFn: (id: string) => api.post(`/accounts/${id}/restore`),
    onSuccess: () => { toast.push('success', t('common.restore') + ' ✓'); qc.invalidateQueries({ queryKey: ['trash'] }); },
    onError: (e) => toast.push('error', e instanceof ApiError ? e.message : t('common.error')),
  });
  const purge = useMutation({
    mutationFn: (id: string) => api.del(`/accounts/${id}/permanent`),
    onSuccess: () => { toast.push('success', 'OK'); qc.invalidateQueries({ queryKey: ['trash'] }); },
    onError: (e) => toast.push('error', e instanceof ApiError ? e.message : t('common.error')),
  });

  return (
    <div>
      <PageHeader title={t('nav.trash')} />
      <Card>
        {isLoading ? <Spinner /> :
         isError ? <ErrorState message={t('common.error')} onRetry={() => refetch()} /> :
         data!.items.length === 0 ? <EmptyState title={t('common.empty')} /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b hairline text-left muted">
                <th className="px-5 py-3 font-medium">UID</th>
                <th className="px-5 py-3 font-medium">{t('common.updated')}</th>
                <th className="px-5 py-3 font-medium text-right">{t('common.actions')}</th>
              </tr></thead>
              <tbody className="divide-y hairline">
                {data!.items.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-5 py-3 font-medium">{a.uid}</td>
                    <td className="px-5 py-3 muted text-xs">{fmtDate(a.deletedAt, lang)}</td>
                    <td className="px-5 py-3">
                      <div className="flex justify-end gap-1">
                        <Button size="sm" variant="outline" icon={<RotateCcw className="h-3.5 w-3.5" />} loading={restore.isPending} onClick={() => restore.mutate(a.id)}>{t('common.restore')}</Button>
                        {user?.role === 'super_admin' && (
                          <Button size="sm" variant="danger" icon={<Trash2 className="h-3.5 w-3.5" />} loading={purge.isPending} onClick={() => { if (confirm('Permanent delete?')) purge.mutate(a.id); }}>{t('common.delete')}</Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && <Pagination page={page} pageSize={20} total={data.total} onPage={setPage} />}
      </Card>
    </div>
  );
}
