import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Download, Search, Eye, EyeOff, Copy, Trash2, Pencil } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { Account, Paged } from '../lib/types';
import { Card, Button, Input, Textarea, Select, Field, Modal, Spinner, ErrorState, EmptyState, Pagination, useToast } from '../components/ui';
import { PageHeader, StatusBadge, fmtDate } from '../components/common';
import { useI18n } from '../i18n/I18nContext';
import { useAuth } from '../auth/AuthContext';

type SecretField = 'password' | 'cookie' | 'token' | 'passmail';

export default function Accounts() {
  const { t, lang } = useI18n();
  const { can, user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState<Account | null>(null);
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

  const reveal = async (acc: Account, field: SecretField) => {
    const k = `${acc.id}:${field}`;
    if (revealed[k] !== undefined) { setRevealed((r) => { const n = { ...r }; delete n[k]; return n; }); return; }
    try {
      const res = await api.get(`/accounts/${acc.id}/secret/${field}`);
      setRevealed((r) => ({ ...r, [k]: res.value }));
    } catch (e) {
      toast.push('error', e instanceof ApiError ? e.message : t('common.error'));
    }
  };

  const copySecret = async (acc: Account, field: SecretField) => {
    try {
      const res = await api.get(`/accounts/${acc.id}/secret/${field}`);
      await navigator.clipboard.writeText(res.value ?? '');
      toast.push('success', t('common.copied'));
    } catch (e) {
      toast.push('error', e instanceof ApiError ? e.message : t('common.error'));
    }
  };

  const copyPlain = async (text: string) => {
    try { await navigator.clipboard.writeText(text ?? ''); toast.push('success', t('common.copied')); }
    catch { toast.push('error', t('common.error')); }
  };

  // Sensitive field cell: masked by default, reveal + copy gated by permission.
  const SecretCell = ({ a, field, has }: { a: Account; field: SecretField; has: boolean }) => {
    if (!has) return <span className="muted text-xs">{t('common.none')}</span>;
    const val = revealed[`${a.id}:${field}`];
    return (
      <div className="flex items-center gap-1.5">
        <code className="text-xs">{val !== undefined ? val : '••••••'}</code>
        {can('account_secrets.reveal') && (
          <button onClick={() => reveal(a, field)} className="text-slate-400 hover:text-primary" aria-label={t('common.reveal')}>
            {val !== undefined ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          </button>
        )}
        {can('account_secrets.copy') && (
          <button onClick={() => copySecret(a, field)} className="text-slate-400 hover:text-primary" aria-label={t('common.copy')}><Copy className="h-3.5 w-3.5" /></button>
        )}
      </div>
    );
  };

  // Non-secret field cell: shows value + a copy button.
  const PlainCell = ({ value }: { value: string }) => {
    if (!value) return <span className="muted text-xs">{t('common.none')}</span>;
    return (
      <div className="flex items-center gap-1.5 max-w-[180px]">
        <span className="truncate" title={value}>{value}</span>
        <button onClick={() => copyPlain(value)} className="shrink-0 text-slate-400 hover:text-primary" aria-label={t('common.copy')}><Copy className="h-3.5 w-3.5" /></button>
      </div>
    );
  };

  const th = 'px-4 py-3 font-medium whitespace-nowrap';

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
                  <th className={th}>{t('acc.uid')}</th>
                  {isAdmin && <th className={th}>{t('acc.owner')}</th>}
                  <th className={th}>{t('acc.password')}</th>
                  <th className={th}>{t('acc.cookie')}</th>
                  <th className={th}>{t('acc.token')}</th>
                  <th className={th}>{t('acc.mail')}</th>
                  <th className={th}>{t('acc.passmail')}</th>
                  <th className={th}>{t('acc.geo')}</th>
                  <th className={th}>{t('acc.ghiChu')}</th>
                  <th className={th}>{t('acc.trangThai')}</th>
                  <th className={`${th} text-right`}>{t('common.actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y hairline">
                {data!.items.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 align-top">
                    <td className="px-4 py-3 font-medium whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <span>{a.uid}</span>
                        <button onClick={() => copyPlain(a.uid)} className="text-slate-400 hover:text-primary" aria-label={t('common.copy')}><Copy className="h-3.5 w-3.5" /></button>
                      </div>
                    </td>
                    {isAdmin && <td className="px-4 py-3 muted whitespace-nowrap">{a.ownerUsername}</td>}
                    <td className="px-4 py-3"><SecretCell a={a} field="password" has={a.hasPassword} /></td>
                    <td className="px-4 py-3"><SecretCell a={a} field="cookie" has={a.hasCookie} /></td>
                    <td className="px-4 py-3"><SecretCell a={a} field="token" has={a.hasToken} /></td>
                    <td className="px-4 py-3"><PlainCell value={a.mail} /></td>
                    <td className="px-4 py-3"><SecretCell a={a} field="passmail" has={a.hasPassmail} /></td>
                    <td className="px-4 py-3"><PlainCell value={a.geo} /></td>
                    <td className="px-4 py-3"><PlainCell value={a.note} /></td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <StatusBadge kind="account" value={a.status} />
                        <button onClick={() => copyPlain(a.status)} className="text-slate-400 hover:text-primary" aria-label={t('common.copy')}><Copy className="h-3.5 w-3.5" /></button>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        {can('accounts.update') && (
                          <button onClick={() => setEditing(a)} className="rounded-lg p-1.5 text-slate-400 hover:text-primary hover:bg-primary/10" aria-label={t('acc.edit')}>
                            <Pencil className="h-4 w-4" />
                          </button>
                        )}
                        {can('accounts.delete') && (
                          <button onClick={() => setConfirmDel(a)} className="rounded-lg p-1.5 text-slate-400 hover:text-danger hover:bg-red-50 dark:hover:bg-red-500/10" aria-label={t('common.delete')}>
                            <Trash2 className="h-4 w-4" />
                          </button>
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

      {addOpen && <ImportModal onClose={() => setAddOpen(false)} onDone={() => { setAddOpen(false); qc.invalidateQueries({ queryKey: ['accounts'] }); }} />}
      {editing && <EditAccountModal acc={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); qc.invalidateQueries({ queryKey: ['accounts'] }); }} />}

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

// ---------- Edit a single account (9 fields) ----------
function EditAccountModal({ acc, onClose, onSaved }: { acc: Account; onClose: () => void; onSaved: () => void }) {
  const { t } = useI18n();
  const toast = useToast();
  // Non-secret fields are prefilled. Secret fields stay blank: blank = keep current.
  const [f, setF] = useState({
    uid: acc.uid, mail: acc.mail, geo: acc.geo, note: acc.note, status: acc.status,
    password: '', cookie: '', token: '', passmail: '',
  });
  const mut = useMutation({
    mutationFn: () => {
      const payload: Record<string, string> = { uid: f.uid, mail: f.mail, geo: f.geo, note: f.note, status: f.status };
      // Only send secrets the user actually typed (blank = unchanged).
      (['password', 'cookie', 'token', 'passmail'] as const).forEach((k) => { if (f[k] !== '') payload[k] = f[k]; });
      return api.put(`/accounts/${acc.id}`, payload);
    },
    onSuccess: () => { toast.push('success', t('common.save') + ' ✓'); onSaved(); },
    onError: (e) => toast.push('error', e instanceof ApiError ? e.message : t('common.error')),
  });
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <Modal open onClose={onClose} wide title={`${t('acc.edit')} · ${acc.uid}`} footer={<>
      <Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
      <Button loading={mut.isPending} disabled={!f.uid.trim()} onClick={() => mut.mutate()}>{t('common.save')}</Button>
    </>}>
      <div className="grid sm:grid-cols-2 gap-x-4">
        <Field label={t('acc.uid')}><Input value={f.uid} onChange={set('uid')} autoFocus /></Field>
        <Field label={t('acc.trangThai')}>
          <Select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as Account['status'] })}>
            <option value="active">{t('status.active')}</option>
            <option value="inactive">{t('status.inactive')}</option>
            <option value="error">{t('status.error')}</option>
          </Select>
        </Field>
        <Field label={t('acc.password')} hint={t('acc.keepBlank')}><Input value={f.password} onChange={set('password')} placeholder="••••••" /></Field>
        <Field label={t('acc.cookie')} hint={t('acc.keepBlank')}><Input value={f.cookie} onChange={set('cookie')} placeholder="••••••" /></Field>
        <Field label={t('acc.token')} hint={t('acc.keepBlank')}><Input value={f.token} onChange={set('token')} placeholder="••••••" /></Field>
        <Field label={t('acc.passmail')} hint={t('acc.keepBlank')}><Input value={f.passmail} onChange={set('passmail')} placeholder="••••••" /></Field>
        <Field label={t('acc.mail')}><Input value={f.mail} onChange={set('mail')} /></Field>
        <Field label={t('acc.geo')}><Input value={f.geo} onChange={set('geo')} /></Field>
        <div className="sm:col-span-2"><Field label={t('acc.ghiChu')}><Input value={f.note} onChange={set('note')} /></Field></div>
      </div>
    </Modal>
  );
}

// ---------- Add accounts: paste many lines (9 fields) ----------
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

  const sample = 'uid1|pass1|cookie1|token1|mail1@example.com|passmail1|VN|ghi chú|active\nuid2|pass2|cookie2|token2|mail2@example.com|passmail2|TH|ghi chú 2|inactive';

  return (
    <Modal open onClose={onClose} wide title={t('acc.addSingle')} footer={<>
      <Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
      <Button variant="outline" loading={prevMut.isPending} disabled={!text.trim()} onClick={() => prevMut.mutate()}>{t('acc.preview')}</Button>
      <Button loading={commitMut.isPending} disabled={!preview || preview.valid === 0} onClick={() => commitMut.mutate()}>{t('acc.commit')}</Button>
    </>}>
      <p className="mb-1 text-sm">{t('acc.bulkHint')}</p>
      <code className="mb-2 block rounded bg-slate-100 dark:bg-slate-800 px-2 py-1 text-[11px] overflow-x-auto whitespace-nowrap">{t('acc.bulkFormat')}</code>
      <Field label={t('acc.addSingle')}>
        <Textarea rows={8} value={text} onChange={(e) => { setText(e.target.value); setPreview(null); }} placeholder={sample} />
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
