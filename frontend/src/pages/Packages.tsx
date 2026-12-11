import { useRef, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Upload, Search, Trash2, Download, Archive, ArchiveRestore, Info, AlertTriangle, Package as PackageIcon } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { Package, Paged } from '../lib/types';
import { Card, Button, Input, Modal, Badge, Spinner, ErrorState, EmptyState, Pagination, useToast } from '../components/ui';
import { PageHeader, fmtDate } from '../components/common';
import { useI18n } from '../i18n/I18nContext';
import { useAuth } from '../auth/AuthContext';

function fmtSize(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

export default function Packages() {
  const { t, lang } = useI18n();
  const { can } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [detail, setDetail] = useState<Package | null>(null);
  const [confirmDel, setConfirmDel] = useState<Package | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const key = ['packages', page, search, showArchived];
  const { data, isLoading, isError, refetch } = useQuery<Paged<Package>>({
    queryKey: key,
    queryFn: () => api.get(`/packages?page=${page}&pageSize=20&search=${encodeURIComponent(search)}&archived=${showArchived}`),
  });

  const uploadFile = async (file: File) => {
    setProgress(0);
    try {
      await api.upload('/packages', file, (p) => setProgress(p));
      toast.push('success', `${t('pkg.upload')} ✓`);
      qc.invalidateQueries({ queryKey: ['packages'] });
    } catch (e) {
      const msg = e instanceof ApiError
        ? (e.code === 'duplicate_package' ? t('pkg.dupFile')
          : (['not_a_zip', 'no_info_plist', 'bad_plist', 'invalid_file', 'no_bundle_id'].includes(e.code) ? t('pkg.invalidFile') : e.message))
        : t('common.error');
      toast.push('error', msg);
    } finally {
      setProgress(null);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const archiveMut = useMutation({
    mutationFn: (p: Package) => api.post(`/packages/${p.id}/archive`, { archived: !p.archived }),
    onSuccess: () => { toast.push('success', t('common.save') + ' ✓'); qc.invalidateQueries({ queryKey: ['packages'] }); },
    onError: (e) => toast.push('error', e instanceof ApiError ? e.message : t('common.error')),
  });
  const delMut = useMutation({
    mutationFn: (id: string) => api.del(`/packages/${id}`),
    onSuccess: () => { toast.push('success', t('common.delete') + ' ✓'); setConfirmDel(null); qc.invalidateQueries({ queryKey: ['packages'] }); },
    onError: (e) => toast.push('error', e instanceof ApiError ? e.message : t('common.error')),
  });

  return (
    <div>
      <PageHeader
        title={t('pkg.title')}
        desc={t('pkg.desc')}
        action={
          can('packages.upload') && (
            <div className="flex items-center gap-3">
              {progress !== null && (
                <div className="flex items-center gap-2 text-sm muted">
                  <span>{t('pkg.uploading')}</span>
                  <div className="h-2 w-28 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                    <div className="h-full bg-primary transition-all" style={{ width: `${progress}%` }} />
                  </div>
                  <span>{progress}%</span>
                </div>
              )}
              <input ref={fileRef} type="file" accept=".tipa,.ipa,application/octet-stream" className="hidden"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadFile(f); }} />
              <Button icon={<Upload className="h-4 w-4" />} disabled={progress !== null} onClick={() => fileRef.current?.click()}>{t('pkg.upload')}</Button>
            </div>
          )
        }
      />

      {/* Honest capability notice: installation is deliberately not offered (no verified installer path). */}
      <div className="mb-4 flex items-start gap-3 rounded-xl border border-amber-300/60 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/10 p-4">
        <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
        <div>
          <p className="font-medium text-amber-800 dark:text-amber-300">{t('pkg.installNoteTitle')}</p>
          <p className="text-sm text-amber-700/90 dark:text-amber-200/80">{t('pkg.installNote')}</p>
        </div>
      </div>

      <Card className="mb-4 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input className="pl-9" placeholder={`${t('common.search')}…`} value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          </div>
          <label className="flex items-center gap-2 text-sm muted cursor-pointer">
            <input type="checkbox" checked={showArchived} onChange={(e) => { setShowArchived(e.target.checked); setPage(1); }} />
            {t('pkg.showArchived')}
          </label>
        </div>
      </Card>

      <Card>
        {isLoading ? <Spinner label={t('common.loading')} /> :
         isError ? <ErrorState message={t('common.error')} onRetry={() => refetch()} retryLabel={t('common.retry')} /> :
         data!.items.length === 0 ? <EmptyState title={t('common.empty')} hint={t('pkg.empty')} /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b hairline text-left muted">
                  <th className="px-4 py-3 font-medium">{t('pkg.name')}</th>
                  <th className="px-4 py-3 font-medium">{t('pkg.bundleId')}</th>
                  <th className="px-4 py-3 font-medium">{t('pkg.version')}</th>
                  <th className="px-4 py-3 font-medium">{t('pkg.minOs')}</th>
                  <th className="px-4 py-3 font-medium">{t('pkg.size')}</th>
                  <th className="px-4 py-3 font-medium">{t('pkg.checksum')}</th>
                  <th className="px-4 py-3 font-medium">{t('pkg.uploadedAt')}</th>
                  <th className="px-4 py-3 font-medium text-right">{t('common.actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y hairline">
                {data!.items.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-medium whitespace-nowrap">
                      <span className="inline-flex items-center gap-2"><PackageIcon className="h-4 w-4 text-primary" />{p.name}{p.archived && <Badge tone="gray">{t('pkg.archive')}</Badge>}</span>
                    </td>
                    <td className="px-4 py-3 muted"><code className="text-xs">{p.bundleId}</code></td>
                    <td className="px-4 py-3 whitespace-nowrap">{p.version || '—'}{p.build ? ` (${p.build})` : ''}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{p.minOs || '—'}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{fmtSize(p.sizeBytes)}</td>
                    <td className="px-4 py-3"><Badge tone="green">{t('pkg.checksumOk')}</Badge> <code className="text-[10px] muted">{p.sha256.slice(0, 10)}…</code></td>
                    <td className="px-4 py-3 muted text-xs whitespace-nowrap">{fmtDate(p.createdAt, lang)}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <button onClick={() => setDetail(p)} className="rounded-lg p-1.5 text-slate-400 hover:text-primary hover:bg-primary/10" aria-label={t('pkg.detail')}><Info className="h-4 w-4" /></button>
                        <a href={api.downloadUrl(`/packages/${p.id}/download`)} className="rounded-lg p-1.5 text-slate-400 hover:text-primary hover:bg-primary/10" aria-label={t('pkg.download')}><Download className="h-4 w-4" /></a>
                        {can('packages.delete') && (
                          <button onClick={() => archiveMut.mutate(p)} className="rounded-lg p-1.5 text-slate-400 hover:text-primary hover:bg-primary/10" aria-label={p.archived ? t('pkg.unarchive') : t('pkg.archive')}>
                            {p.archived ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
                          </button>
                        )}
                        {can('packages.delete') && (
                          <button onClick={() => setConfirmDel(p)} className="rounded-lg p-1.5 text-slate-400 hover:text-danger hover:bg-red-50 dark:hover:bg-red-500/10" aria-label={t('common.delete')}><Trash2 className="h-4 w-4" /></button>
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

      {/* Detail */}
      <Modal open={!!detail} onClose={() => setDetail(null)} title={t('pkg.detail')} footer={<Button variant="ghost" onClick={() => setDetail(null)}>{t('common.close')}</Button>}>
        {detail && (
          <dl className="grid grid-cols-3 gap-y-2 text-sm">
            {([
              [t('pkg.name'), detail.name],
              [t('pkg.bundleId'), detail.bundleId],
              [t('pkg.version'), `${detail.version || '—'}${detail.build ? ` (${detail.build})` : ''}`],
              [t('pkg.minOs'), detail.minOs || '—'],
              [t('pkg.platforms'), detail.platforms.join(', ') || '—'],
              [t('pkg.size'), fmtSize(detail.sizeBytes)],
              [t('pkg.uploadedBy'), detail.uploaderName || '—'],
              [t('pkg.uploadedAt'), fmtDate(detail.createdAt, lang)],
            ] as [string, string][]).map(([k, v]) => (
              <div key={k} className="contents"><dt className="muted">{k}</dt><dd className="col-span-2 break-all">{v}</dd></div>
            ))}
            <div className="contents"><dt className="muted">{t('pkg.checksum')}</dt><dd className="col-span-2 break-all"><code className="text-xs">{detail.sha256}</code></dd></div>
          </dl>
        )}
      </Modal>

      {/* Delete confirm */}
      <Modal open={!!confirmDel} onClose={() => setConfirmDel(null)} title={t('common.delete')}
        footer={<>
          <Button variant="ghost" onClick={() => setConfirmDel(null)}>{t('common.cancel')}</Button>
          <Button variant="danger" loading={delMut.isPending} onClick={() => confirmDel && delMut.mutate(confirmDel.id)}>{t('common.delete')}</Button>
        </>}>
        <p className="text-sm">{t('pkg.deleteConfirm')}</p>
        {confirmDel && <p className="mt-2 font-medium">{confirmDel.name} · <code className="text-xs">{confirmDel.bundleId}</code></p>}
      </Modal>
    </div>
  );
}
