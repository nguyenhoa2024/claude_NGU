import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Upload, Download, Search, Eye, EyeOff, Copy, Trash2 } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { Account, Paged } from '../lib/types';
import { Card, Button, Input, Textarea, Select, Field, Modal, Spinner, ErrorState, EmptyState, Pagination, Badge, useToast } from '../components/ui';
import { PageHeader, StatusBadge, fmtDate } from '../components/common';
import { useI18n } from '../i18n/I18nContext';
import { useAuth } from '../auth/AuthContext';

export default function Accounts() {
  const { t, lang } = useI18n();
  const { can, user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [confirmDel, setConfirmDel] = useState<Account | null>(null);
  const [revealed, setRevealed] = useState<Record<string, string>>({});

  const key = ['accounts', page, search, status];
  const { data, isLoading, isError, refetch } = useQuery<Paged<Account>>({
    queryKey: key,
    queryFn: () => api.get(`/accounts?page=${page}&pageSize=20&search=${encodeURIComponent(search)}&status=${status}`),
  });

  const isAdmin = user?.role !== 'customer';

  const delMut = useMutation({
    mutationFn: (id: string) => api.del(`/accounts/${id}`),
    onSuccess: () => { toast.push('success', t('common.delete') + ' ✓'); setConfirmDel(null); qc.invalidateQueries({ queryKey: ['accounts'] }); },
    onError: (e) => toast.push('error', e instanceof ApiError ? e.message : t('common.error')),
  });

  const reveal = async (acc: Account, field: 'password' | 'cookie' | 'token') => {
    const k = `${acc.id}:${field}`;
    if (revealed[k] !== undefined) { setRevealed((r) => { const n = { ...r }; delete n[k]; return n; }); return; }
    try {
      const res = await api.get(`/accounts/${acc.id}/secret/${field}`);
      setRevealed((r) => ({ ...r, [k]: res.value }));
    } catch (e) {
      toast.push('error', e instanceof ApiError ? e.message : t('common.error'));
    }
  };

  const copy = async (acc: Account, field: 'password' | 'cookie' | 'token') => {
    try {
      const res = await api.get(`/accounts/${acc.id}/secret/${field}`);
      await navigator.clipboard.writeText(res.value);
      toast.push('success', t('common.copied'));
    } catch (e) {
      toast.push('error', e instanceof ApiError ? e.message : t('common.error'));
    }
  };

  return (
    <div>
      <PageHeader
        title={isAdmin ? t('nav.accounts') : t('nav.myAccounts')}
        desc={t('acc.secretsHidden')}
        action={
          <div className="flex flex-wrap gap-2">
            {can('import_export.export') && (
              <a href={api.downloadUrl('/accounts/export')}><Button variant="outline" icon={<Download className="h-4 w-4" />}>{t('acc.exportMasked')}</Button></a>
            )}
            {can('import_export.import') && (
              <Button variant="outline" icon={<Upload className="h-4 w-4" />} onClick={() => setImportOpen(true)}>{t('acc.bulkImport')}</Button>
            )}
            {can('accounts.create') && (
              <Button icon={<Plus className="h-4 w-4" />} onClick={() => setAddOpen(true)}>{t('acc.addSingle')}</Button>
            )}
          </div>
        }
      />

      <Card className="mb-4 p-4">
        <div className="flex flex-wrap gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input className="pl-9" placeholder={`${t('common.search')} UID…`} value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          </div>
          <Select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
            <option value="">{t('common.all')} · {t('common.status')}</option>
            <option value="active">{t('status.active')}</option>
            <option value="inactive">{t('status.inactive')}</option>
            <option value="error">{t('status.error')}</option>
          </Select>
        </div>
      </Card>

      <Card>
        {isLoading ? <Spinner label={t('common.loading')} /> :
         isError ? <ErrorState message={t('common.error')} onRetry={() => refetch()} retryLabel={t('common.retry')} /> :
         data!.items.length === 0 ? <EmptyState title={t('common.empty')} hint={t('acc.bulkFormat')} /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b hairline text-left muted">
                  <th className="px-5 py-3 font-medium">{t('acc.uid')}</th>
                  {isAdmin && <th className="px-5 py-3 font-medium">{t('acc.owner')}</th>}
                  <th className="px-5 py-3 font-medium">{t('acc.password')}</th>
                  <th className="px-5 py-3 font-medium">{t('acc.cookie')} / {t('acc.token')}</th>
                  <th className="px-5 py-3 font-medium">{t('common.status')}</th>
                  <th className="px-5 py-3 font-medium">{t('common.created')}</th>
                  <th className="px-5 py-3 font-medium text-right">{t('common.actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y hairline">
                {data!.items.map((a) => {
                  const pw = revealed[`${a.id}:password`];
                  return (
                    <tr key={a.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-5 py-3 font-medium">{a.uid}</td>
                      {isAdmin && <td className="px-5 py-3 muted">{a.ownerUsername}</td>}
                      <td className="px-5 py-3">
                        {a.hasPassword ? (
                          <div className="flex items-center gap-1.5">
                            <code className="text-xs">{pw !== undefined ? pw : '••••••••'}</code>
                            {can('account_secrets.reveal') && (
                              <button onClick={() => reveal(a, 'password')} className="text-slate-400 hover:text-primary" aria-label={t('common.reveal')}>
                                {pw !== undefined ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                              </button>
                            )}
                            {can('account_secrets.copy') && (
                              <button onClick={() => copy(a, 'password')} className="text-slate-400 hover:text-primary" aria-label={t('common.copy')}><Copy className="h-3.5 w-3.5" /></button>
                            )}
                          </div>
                        ) : <span className="muted text-xs">{t('common.none')}</span>}
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex gap-1">
                          {a.hasCookie ? <Badge tone="blue">Cookie</Badge> : null}
                          {a.hasToken ? <Badge tone="green">Token</Badge> : null}
                          {!a.hasCookie && !a.hasToken && <span className="muted text-xs">{t('common.none')}</span>}
                        </div>
                      </td>
                      <td className="px-5 py-3"><StatusBadge kind="account" value={a.status} /></td>
                      <td className="px-5 py-3 muted text-xs">{fmtDate(a.createdAt, lang)}</td>
                      <td className="px-5 py-3">
                        <div className="flex justify-end gap-1">
                          {can('accounts.delete') && (
                            <button onClick={() => setConfirmDel(a)} className="rounded-lg p-1.5 text-slate-400 hover:text-danger hover:bg-red-50 dark:hover:bg-red-500/10" aria-label={t('common.delete')}>
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {data && <Pagination page={page} pageSize={20} total={data.total} onPage={setPage} />}
      </Card>

      {addOpen && <AddAccountModal onClose={() => setAddOpen(false)} onSaved={() => { setAddOpen(false); qc.invalidateQueries({ queryKey: ['accounts'] }); }} />}
      {importOpen && <ImportModal onClose={() => setImportOpen(false)} onDone={() => { setImportOpen(false); qc.invalidateQueries({ queryKey: ['accounts'] }); }} />}

      <Modal
        open={!!confirmDel}
        onClose={() => setConfirmDel(null)}
        title={t('common.delete')}
        footer={<>
          <Button variant="ghost" onClick={() => setConfirmDel(null)}>{t('common.cancel')}</Button>
          <Button variant="danger" loading={delMut.isPending} onClick={() => confirmDel && delMut.mutate(confirmDel.id)}>{t('common.delete')}</Button>
        </>}
      >
        <p className="text-sm">{t('acc.deleteConfirm')}</p>
        {confirmDel && <p className="mt-2 font-medium">{confirmDel.uid}</p>}
      </Modal>
    </div>
  );
}

function AddAccountModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { t } = useI18n();
  const toast = useToast();
  const [f, setF] = useState({ uid: '', password: '', cookie: '', token: '', note: '' });
  const mut = useMutation({
    mutationFn: () => api.post('/accounts', f),
    onSuccess: () => { toast.push('success', t('common.create') + ' ✓'); onSaved(); },
    onError: (e) => toast.push('error', e instanceof ApiError ? e.message : t('common.error')),
  });
  return (
    <Modal open onClose={onClose} title={t('acc.addSingle')} footer={<>
      <Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
      <Button loading={mut.isPending} disabled={!f.uid.trim()} onClick={() => mut.mutate()}>{t('common.save')}</Button>
    </>}>
      <Field label={t('acc.uid')}><Input value={f.uid} onChange={(e) => setF({ ...f, uid: e.target.value })} autoFocus /></Field>
      <Field label={t('acc.password')}><Input value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
      <Field label={t('acc.cookie')}><Input value={f.cookie} onChange={(e) => setF({ ...f, cookie: e.target.value })} /></Field>
      <Field label={t('acc.token')}><Input value={f.token} onChange={(e) => setF({ ...f, token: e.target.value })} /></Field>
      <Field label={t('common.note')}><Input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
    </Modal>
  );
}

function ImportModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { t } = useI18n();
  const toast = useToast();
  const [text, setText] = useState('');
  const [policy, setPolicy] = useState<'skip' | 'update'>('skip');
  const [preview, setPreview] = useState<any>(null);

  const prevMut = useMutation({
    mutationFn: () => api.post('/accounts/import/preview', { text }),
    onSuccess: (d) => setPreview(d),
    onError: (e) => toast.push('error', e instanceof ApiError ? e.message : t('common.error')),
  });
  const commitMut = useMutation({
    mutationFn: () => api.post('/accounts/import/commit', { text, duplicatePolicy: policy }),
    onSuccess: (d: any) => { toast.push('success', `+${d.inserted} · ~${d.updated} · ⏭${d.skipped} · ✗${d.failed}`); onDone(); },
    onError: (e) => toast.push('error', e instanceof ApiError ? e.message : t('common.error')),
  });

  return (
    <Modal open onClose={onClose} wide title={t('acc.bulkImport')} footer={<>
      <Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
      <Button variant="outline" loading={prevMut.isPending} disabled={!text.trim()} onClick={() => prevMut.mutate()}>{t('acc.preview')}</Button>
      <Button loading={commitMut.isPending} disabled={!preview || preview.valid === 0} onClick={() => commitMut.mutate()}>{t('acc.commit')}</Button>
    </>}>
      <Field label={t('acc.bulkImport')} hint={t('acc.bulkFormat')}>
        <Textarea rows={8} value={text} onChange={(e) => { setText(e.target.value); setPreview(null); }} placeholder={'user001|pass|cookie|token\nuser002|pass2|cookie2|token2'} />
      </Field>
      <Field label={t('acc.dupPolicy')}>
        <Select value={policy} onChange={(e) => setPolicy(e.target.value as any)}>
          <option value="skip">{t('acc.skip')}</option>
          <option value="update">{t('acc.update')}</option>
        </Select>
      </Field>
      {preview && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center">
          {[['acc.total', preview.total], ['acc.valid', preview.valid], ['acc.invalid', preview.invalid], ['acc.dupInput', preview.duplicatesInInput], ['acc.existing', preview.existingInDb]].map(([k, v]) => (
            <div key={k as string} className="rounded-lg surface-2 p-3">
              <p className="text-lg font-bold">{v as number}</p>
              <p className="text-xs muted">{t(k as string)}</p>
            </div>
          ))}
        </div>
      )}
      {preview?.errors?.length > 0 && (
        <div className="rounded-lg bg-red-50 dark:bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300 max-h-32 overflow-y-auto">
          {preview.errors.map((e: any) => <div key={e.lineNo}>#{e.lineNo}: {e.error}</div>)}
        </div>
      )}
    </Modal>
  );
}
