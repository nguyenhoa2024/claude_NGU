import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Plus, Search, KeySquare, ShieldCheck, ShieldAlert, Info, Download, Ban, RotateCcw,
  PauseCircle, PlayCircle, Copy, AlertTriangle, FileDown, Trash2, CheckCircle2, XCircle,
} from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { License, LicenseDetail, SigningKey, Paged, UserRow } from '../lib/types';
import { Card, Button, Input, Textarea, Select, Field, Modal, Badge, Spinner, ErrorState, EmptyState, Pagination, useToast } from '../components/ui';
import { PageHeader, fmtDate } from '../components/common';
import { useI18n } from '../i18n/I18nContext';
import { useAuth } from '../auth/AuthContext';

function statusTone(s: string): 'green' | 'gray' | 'red' | 'amber' {
  switch (s) {
    case 'active': return 'green';
    case 'suspended': return 'amber';
    case 'revoked': return 'red';
    case 'expired': return 'gray';
    default: return 'gray';
  }
}

function LicenseStatusBadge({ s }: { s: string }) {
  const { t } = useI18n();
  const label = t(`status.${s}` as any) || s;
  return <Badge tone={statusTone(s)}>{label}</Badge>;
}

export default function Activator() {
  const { t, lang } = useI18n();
  const { can } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [showVerify, setShowVerify] = useState(false);

  const listKey = ['licenses', page, search, status];
  const { data, isLoading, isError, refetch } = useQuery<Paged<License>>({
    queryKey: listKey,
    queryFn: () => api.get(`/activator/licenses?page=${page}&pageSize=20&search=${encodeURIComponent(search)}&status=${status}`),
  });

  const keysQ = useQuery<{ keys: SigningKey[] }>({ queryKey: ['activator-keys'], queryFn: () => api.get('/activator/keys') });
  const activeKey = keysQ.data?.keys.find((k) => k.status === 'active');

  const invalidate = () => { qc.invalidateQueries({ queryKey: ['licenses'] }); if (detailId) qc.invalidateQueries({ queryKey: ['license', detailId] }); };

  const rotateMut = useMutation({
    mutationFn: () => api.post('/activator/keys/rotate'),
    onSuccess: () => { toast.push('success', t('act.rotateKey') + ' ✓'); qc.invalidateQueries({ queryKey: ['activator-keys'] }); },
    onError: (e) => toast.push('error', e instanceof ApiError ? e.message : t('common.error')),
  });
  const [confirmRotate, setConfirmRotate] = useState(false);

  const copyPub = async () => {
    if (!activeKey) return;
    try { await navigator.clipboard.writeText(activeKey.publicKeyPem); toast.push('success', t('act.copyPubkey') + ' ✓'); }
    catch { toast.push('error', t('common.error')); }
  };

  return (
    <div>
      <PageHeader
        title={t('act.title')}
        desc={t('act.desc')}
        action={
          <div className="flex items-center gap-2">
            {can('licenses.export') && (
              <a href={api.downloadUrl('/activator/licenses/export')} className="inline-flex items-center gap-2 rounded-xl border hairline px-3 py-2 text-sm hover:bg-slate-50 dark:hover:bg-slate-800">
                <FileDown className="h-4 w-4" /> {t('act.export')}
              </a>
            )}
            <Button variant="ghost" icon={<ShieldCheck className="h-4 w-4" />} onClick={() => setShowVerify(true)}>{t('act.verify')}</Button>
            {can('licenses.create') && <Button icon={<Plus className="h-4 w-4" />} onClick={() => setShowCreate(true)}>{t('act.new')}</Button>}
          </div>
        }
      />

      {/* Honest scope notice: the iOS client itself is out of scope / BLOCKED. */}
      <div className="mb-4 flex items-start gap-3 rounded-xl border border-amber-300/60 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/10 p-4">
        <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
        <div>
          <p className="font-medium text-amber-800 dark:text-amber-300">{t('act.clientNoteTitle')}</p>
          <p className="text-sm text-amber-700/90 dark:text-amber-200/80">{t('act.clientNote')}</p>
        </div>
      </div>

      {/* Signing keys */}
      <Card className="mb-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <KeySquare className="h-5 w-5 shrink-0 text-primary mt-0.5" />
            <div>
              <p className="font-medium">{t('act.keys')}</p>
              <p className="text-sm muted max-w-2xl">{t('act.keysDesc')}</p>
              {activeKey && (
                <p className="mt-1 text-xs muted">
                  {t('act.activeKey')}: <code>{activeKey.kid}</code> · {activeKey.algo} · {fmtDate(activeKey.createdAt, lang)}
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {activeKey && <Button variant="ghost" size="sm" icon={<Copy className="h-4 w-4" />} onClick={copyPub}>{t('act.copyPubkey')}</Button>}
            {can('licenses.manage_keys') && <Button variant="ghost" size="sm" icon={<RotateCcw className="h-4 w-4" />} onClick={() => setConfirmRotate(true)}>{t('act.rotateKey')}</Button>}
          </div>
        </div>
      </Card>

      {/* Filters */}
      <Card className="mb-4 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input className="pl-9" placeholder={`${t('common.search')}…`} value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          </div>
          <Select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="min-w-[160px]">
            <option value="">{t('act.allStatuses')}</option>
            <option value="active">{t('status.active')}</option>
            <option value="suspended">{t('status.suspended')}</option>
            <option value="revoked">{t('status.revoked')}</option>
          </Select>
        </div>
      </Card>

      <Card>
        {isLoading ? <Spinner label={t('common.loading')} /> :
         isError ? <ErrorState message={t('common.error')} onRetry={() => refetch()} retryLabel={t('common.retry')} /> :
         data!.items.length === 0 ? <EmptyState title={t('common.empty')} hint={t('act.empty')} /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b hairline text-left muted">
                  <th className="px-4 py-3 font-medium">{t('act.licenseKey')}</th>
                  <th className="px-4 py-3 font-medium">{t('act.plan')}</th>
                  <th className="px-4 py-3 font-medium">{t('act.status')}</th>
                  <th className="px-4 py-3 font-medium">{t('act.bindings')}</th>
                  <th className="px-4 py-3 font-medium">{t('act.owner')}</th>
                  <th className="px-4 py-3 font-medium">{t('act.expiresAt')}</th>
                  <th className="px-4 py-3 font-medium text-right">{t('common.actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y hairline">
                {data!.items.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 whitespace-nowrap"><code className="text-xs font-medium">{l.licenseKey}</code></td>
                    <td className="px-4 py-3">{l.plan || '—'}</td>
                    <td className="px-4 py-3"><LicenseStatusBadge s={l.effectiveStatus} /></td>
                    <td className="px-4 py-3 whitespace-nowrap">{l.activeBindings ?? 0} / {l.maxActivations}</td>
                    <td className="px-4 py-3 muted">{l.ownerName || t('act.ownerNone')}</td>
                    <td className="px-4 py-3 muted text-xs whitespace-nowrap">{l.expiresAt ? fmtDate(l.expiresAt, lang) : t('act.neverExpires')}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end">
                        <button onClick={() => setDetailId(l.id)} className="rounded-lg p-1.5 text-slate-400 hover:text-primary hover:bg-primary/10" aria-label={t('act.detail')}><Info className="h-4 w-4" /></button>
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

      {showCreate && <CreateModal onClose={() => setShowCreate(false)} onDone={() => { setShowCreate(false); invalidate(); }} />}
      {detailId && <DetailModal id={detailId} onClose={() => setDetailId(null)} onChanged={invalidate} />}
      {showVerify && <VerifyModal onClose={() => setShowVerify(false)} />}

      <Modal open={confirmRotate} onClose={() => setConfirmRotate(false)} title={t('act.rotateKey')}
        footer={<>
          <Button variant="ghost" onClick={() => setConfirmRotate(false)}>{t('common.cancel')}</Button>
          <Button loading={rotateMut.isPending} onClick={() => rotateMut.mutate(undefined, { onSuccess: () => setConfirmRotate(false) })}>{t('act.rotateKey')}</Button>
        </>}>
        <p className="text-sm">{t('act.rotateConfirm')}</p>
      </Modal>
    </div>
  );
}

// ---------------------------------------------------------------- Create modal
function CreateModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { t } = useI18n();
  const { can } = useAuth();
  const toast = useToast();
  const [plan, setPlan] = useState('');
  const [features, setFeatures] = useState('');
  const [maxActivations, setMaxActivations] = useState(1);
  const [expiresAt, setExpiresAt] = useState('');
  const [ownerUserId, setOwnerUserId] = useState('');
  const [note, setNote] = useState('');

  const usersQ = useQuery<Paged<UserRow>>({ queryKey: ['users-for-owner'], queryFn: () => api.get('/users?pageSize=100'), enabled: can('users.view') });
  const customers = (usersQ.data?.items ?? []).filter((u) => u.role === 'customer');

  const mut = useMutation({
    mutationFn: () => api.post('/activator/licenses', {
      plan: plan || undefined,
      features: features.split('\n').map((s) => s.trim()).filter(Boolean),
      maxActivations,
      expiresAt: expiresAt ? new Date(expiresAt).toISOString() : null,
      ownerUserId: ownerUserId || null,
      note: note || undefined,
    }),
    onSuccess: (lic: License) => { toast.push('success', `${t('act.new')} ✓ · ${lic.licenseKey}`); onDone(); },
    onError: (e) => toast.push('error', e instanceof ApiError ? e.message : t('common.error')),
  });

  return (
    <Modal open onClose={onClose} title={t('act.new')} wide
      footer={<>
        <Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
        <Button loading={mut.isPending} onClick={() => mut.mutate()}>{t('act.new')}</Button>
      </>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('act.plan')}><Input value={plan} onChange={(e) => setPlan(e.target.value)} placeholder="pro" /></Field>
        <Field label={t('act.maxActivations')}><Input type="number" min={1} value={maxActivations} onChange={(e) => setMaxActivations(Math.max(1, parseInt(e.target.value, 10) || 1))} /></Field>
        <Field label={t('act.owner')}>
          {can('users.view') ? (
            <Select value={ownerUserId} onChange={(e) => setOwnerUserId(e.target.value)}>
              <option value="">{t('act.ownerNone')}</option>
              {customers.map((u) => <option key={u.id} value={u.id}>{u.displayName || u.username}</option>)}
            </Select>
          ) : <Input disabled value={t('act.ownerNone')} />}
        </Field>
        <Field label={t('act.expiresAt')} hint={t('act.neverExpires')}><Input type="datetime-local" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} /></Field>
        <div className="sm:col-span-2">
          <Field label={t('act.features')} hint={t('act.featuresHint')}>
            <Textarea rows={3} value={features} onChange={(e) => setFeatures(e.target.value)} placeholder={'device.info\nautomation.run'} />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label={t('act.note')}><Input value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        </div>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- Detail modal
function DetailModal({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const { t, lang } = useI18n();
  const { can } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const { data, isLoading, isError, refetch } = useQuery<LicenseDetail>({ queryKey: ['license', id], queryFn: () => api.get(`/activator/licenses/${id}`) });

  const [confirm, setConfirm] = useState<null | 'suspend' | 'restore' | 'revoke' | { unbind: string }>(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [showOffline, setShowOffline] = useState(false);
  const [showRenew, setShowRenew] = useState(false);

  const after = () => { refetch(); qc.invalidateQueries({ queryKey: ['licenses'] }); onChanged(); };
  const run = (p: Promise<unknown>, okMsg: string) => p
    .then(() => { toast.push('success', okMsg); setConfirm(null); after(); })
    .catch((e) => toast.push('error', e instanceof ApiError ? e.message : t('common.error')));

  const lic = data?.license;

  return (
    <Modal open onClose={onClose} title={t('act.detail')} wide
      footer={<Button variant="ghost" onClick={onClose}>{t('common.close')}</Button>}>
      {isLoading ? <Spinner label={t('common.loading')} /> :
       isError || !lic ? <ErrorState message={t('common.error')} onRetry={() => refetch()} retryLabel={t('common.retry')} /> : (
        <div className="space-y-5">
          {/* Summary + lifecycle actions */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <code className="text-sm font-medium">{lic.licenseKey}</code>
              <LicenseStatusBadge s={lic.effectiveStatus} />
            </div>
            <div className="flex flex-wrap gap-2">
              {can('licenses.issue_offline') && lic.status !== 'revoked' && (
                <Button size="sm" variant="ghost" icon={<Download className="h-4 w-4" />} onClick={() => setShowOffline(true)}>{t('act.issueOffline')}</Button>
              )}
              {can('licenses.update') && <Button size="sm" variant="ghost" icon={<RotateCcw className="h-4 w-4" />} onClick={() => setShowRenew(true)}>{t('act.renew')}</Button>}
              {can('licenses.update') && lic.status === 'active' && (
                <Button size="sm" variant="ghost" icon={<PauseCircle className="h-4 w-4" />} onClick={() => setConfirm('suspend')}>{t('act.suspend')}</Button>
              )}
              {can('licenses.update') && lic.status === 'suspended' && (
                <Button size="sm" variant="ghost" icon={<PlayCircle className="h-4 w-4" />} onClick={() => setConfirm('restore')}>{t('act.restore')}</Button>
              )}
              {can('licenses.update') && lic.status === 'revoked' && (
                <Button size="sm" variant="ghost" icon={<PlayCircle className="h-4 w-4" />} onClick={() => setConfirm('restore')}>{t('act.restore')}</Button>
              )}
              {can('licenses.revoke') && lic.status !== 'revoked' && (
                <Button size="sm" variant="danger" icon={<Ban className="h-4 w-4" />} onClick={() => { setRevokeReason(''); setConfirm('revoke'); }}>{t('act.revoke')}</Button>
              )}
            </div>
          </div>

          {/* Fields */}
          <dl className="grid grid-cols-3 gap-y-2 text-sm">
            {([
              [t('act.product'), lic.product],
              [t('act.plan'), lic.plan || '—'],
              [t('act.features'), lic.features.join(', ') || '—'],
              [t('act.owner'), lic.ownerName || t('act.ownerNone')],
              [t('act.maxActivations'), String(lic.maxActivations)],
              [t('act.policyVersion'), String(lic.policyVersion)],
              [t('act.issuedAt'), fmtDate(lic.issuedAt, lang)],
              [t('act.expiresAt'), lic.expiresAt ? fmtDate(lic.expiresAt, lang) : t('act.neverExpires')],
              [t('act.note'), lic.note || '—'],
            ] as [string, string][]).map(([k, v]) => (
              <div key={k} className="contents"><dt className="muted">{k}</dt><dd className="col-span-2 break-all">{v}</dd></div>
            ))}
            {lic.status === 'revoked' && lic.revokeReason && (
              <div className="contents"><dt className="muted">{t('act.revokeReason')}</dt><dd className="col-span-2 break-all text-red-600 dark:text-red-400">{lic.revokeReason}</dd></div>
            )}
          </dl>

          {/* Devices */}
          <div>
            <h4 className="mb-2 text-sm font-semibold">{t('act.devices')} ({data!.activations.filter((a) => a.status === 'active').length})</h4>
            {data!.activations.length === 0 ? <p className="text-sm muted">—</p> : (
              <div className="overflow-x-auto rounded-lg border hairline">
                <table className="w-full text-sm">
                  <thead><tr className="border-b hairline text-left muted">
                    <th className="px-3 py-2 font-medium">{t('act.deviceId')}</th>
                    <th className="px-3 py-2 font-medium">{t('act.deviceName')}</th>
                    <th className="px-3 py-2 font-medium">{t('act.clientVersion')}</th>
                    <th className="px-3 py-2 font-medium">{t('act.status')}</th>
                    <th className="px-3 py-2 font-medium">{t('act.lastValidated')}</th>
                    <th className="px-3 py-2 font-medium text-right">{t('common.actions')}</th>
                  </tr></thead>
                  <tbody className="divide-y hairline">
                    {data!.activations.map((a) => (
                      <tr key={a.id}>
                        <td className="px-3 py-2"><code className="text-xs break-all">{a.deviceBindingId}</code></td>
                        <td className="px-3 py-2">{a.deviceName || '—'}</td>
                        <td className="px-3 py-2 muted">{a.clientVersion || '—'}</td>
                        <td className="px-3 py-2"><Badge tone={a.status === 'active' ? 'green' : 'gray'}>{a.status}</Badge></td>
                        <td className="px-3 py-2 muted text-xs whitespace-nowrap">{fmtDate(a.lastValidatedAt, lang)}</td>
                        <td className="px-3 py-2 text-right">
                          {can('licenses.update') && a.status === 'active' && (
                            <button onClick={() => setConfirm({ unbind: a.id })} className="rounded-lg p-1.5 text-slate-400 hover:text-danger hover:bg-red-50 dark:hover:bg-red-500/10" aria-label={t('act.unbind')}><Trash2 className="h-4 w-4" /></button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Events */}
          <div>
            <h4 className="mb-2 text-sm font-semibold">{t('act.events')}</h4>
            {data!.events.length === 0 ? <p className="text-sm muted">{t('act.noEvents')}</p> : (
              <div className="max-h-48 overflow-y-auto rounded-lg border hairline">
                <table className="w-full text-xs">
                  <tbody className="divide-y hairline">
                    {data!.events.map((e, i) => (
                      <tr key={i}>
                        <td className="px-3 py-1.5 whitespace-nowrap muted">{fmtDate(e.createdAt, lang)}</td>
                        <td className="px-3 py-1.5">{e.event}</td>
                        <td className="px-3 py-1.5">{e.result === 'success'
                          ? <span className="inline-flex items-center gap-1 text-primary"><CheckCircle2 className="h-3.5 w-3.5" />{e.result}</span>
                          : <span className="inline-flex items-center gap-1 text-red-600 dark:text-red-400"><XCircle className="h-3.5 w-3.5" />{e.reason || e.result}</span>}</td>
                        <td className="px-3 py-1.5 muted break-all">{e.deviceBindingId || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Lifecycle confirms */}
      <Modal open={confirm === 'suspend'} onClose={() => setConfirm(null)} title={t('act.suspend')}
        footer={<><Button variant="ghost" onClick={() => setConfirm(null)}>{t('common.cancel')}</Button>
          <Button onClick={() => run(api.post(`/activator/licenses/${id}/suspend`), t('act.suspend') + ' ✓')}>{t('act.suspend')}</Button></>}>
        <p className="text-sm">{t('act.suspend')}?</p>
      </Modal>
      <Modal open={confirm === 'restore'} onClose={() => setConfirm(null)} title={t('act.restore')}
        footer={<><Button variant="ghost" onClick={() => setConfirm(null)}>{t('common.cancel')}</Button>
          <Button onClick={() => run(api.post(`/activator/licenses/${id}/restore`), t('act.restore') + ' ✓')}>{t('act.restore')}</Button></>}>
        <p className="text-sm">{t('act.restore')}?</p>
      </Modal>
      <Modal open={confirm === 'revoke'} onClose={() => setConfirm(null)} title={t('act.revoke')}
        footer={<><Button variant="ghost" onClick={() => setConfirm(null)}>{t('common.cancel')}</Button>
          <Button variant="danger" onClick={() => run(api.post(`/activator/licenses/${id}/revoke`, { reason: revokeReason }), t('act.revoke') + ' ✓')}>{t('act.revoke')}</Button></>}>
        <p className="text-sm mb-3">{t('act.revokeConfirm')}</p>
        <Field label={t('act.revokeReason')}><Input value={revokeReason} onChange={(e) => setRevokeReason(e.target.value)} /></Field>
      </Modal>
      <Modal open={!!(confirm && typeof confirm === 'object' && 'unbind' in confirm)} onClose={() => setConfirm(null)} title={t('act.unbind')}
        footer={<><Button variant="ghost" onClick={() => setConfirm(null)}>{t('common.cancel')}</Button>
          <Button variant="danger" onClick={() => { if (confirm && typeof confirm === 'object') run(api.post(`/activator/licenses/${id}/activations/${confirm.unbind}/unbind`), t('act.unbind') + ' ✓'); }}>{t('act.unbind')}</Button></>}>
        <p className="text-sm">{t('act.unbindConfirm')}</p>
      </Modal>

      {showRenew && lic && <RenewModal id={id} current={lic.expiresAt} onClose={() => setShowRenew(false)} onDone={() => { setShowRenew(false); after(); }} />}
      {showOffline && lic && <OfflineModal id={id} onClose={() => setShowOffline(false)} onDone={() => { setShowOffline(false); after(); }} />}
    </Modal>
  );
}

function RenewModal({ id, current, onClose, onDone }: { id: string; current: string | null; onClose: () => void; onDone: () => void }) {
  const { t } = useI18n();
  const toast = useToast();
  const [expiresAt, setExpiresAt] = useState(current ? current.slice(0, 16) : '');
  const mut = useMutation({
    mutationFn: () => api.post(`/activator/licenses/${id}/renew`, { expiresAt: expiresAt ? new Date(expiresAt).toISOString() : null }),
    onSuccess: () => { toast.push('success', t('act.renew') + ' ✓'); onDone(); },
    onError: (e) => toast.push('error', e instanceof ApiError ? e.message : t('common.error')),
  });
  return (
    <Modal open onClose={onClose} title={t('act.renew')}
      footer={<><Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button><Button loading={mut.isPending} onClick={() => mut.mutate()}>{t('act.renew')}</Button></>}>
      <Field label={t('act.newExpiry')} hint={t('act.neverExpires')}><Input type="datetime-local" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} /></Field>
    </Modal>
  );
}

function OfflineModal({ id, onClose, onDone }: { id: string; onClose: () => void; onDone: () => void }) {
  const { t } = useI18n();
  const toast = useToast();
  const [deviceBindingId, setDeviceBindingId] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [busy, setBusy] = useState(false);

  const issue = async () => {
    if (deviceBindingId.trim().length < 4) { toast.push('error', t('act.offlineDevice')); return; }
    setBusy(true);
    try {
      const res = await fetch(api.downloadUrl(`/activator/licenses/${id}/offline`), {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deviceBindingId: deviceBindingId.trim(), expiresAt: expiresAt ? new Date(expiresAt).toISOString() : null }),
      });
      if (!res.ok) {
        const b = await res.json().catch(() => ({}));
        throw new ApiError(res.status, b.error ?? { code: 'error', message: res.statusText });
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `license-${deviceBindingId.trim()}.tipalic.json`;
      document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
      toast.push('success', t('act.offlineDownload') + ' ✓');
      onDone();
    } catch (e) {
      toast.push('error', e instanceof ApiError ? e.message : t('common.error'));
    } finally { setBusy(false); }
  };

  return (
    <Modal open onClose={onClose} title={t('act.issueOffline')} wide
      footer={<><Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button><Button loading={busy} icon={<Download className="h-4 w-4" />} onClick={issue}>{t('act.offlineDownload')}</Button></>}>
      <div className="mb-4 flex items-start gap-3 rounded-xl border border-blue-300/60 bg-blue-50 dark:border-blue-500/30 dark:bg-blue-500/10 p-3">
        <Info className="h-5 w-5 shrink-0 text-blue-600 dark:text-blue-400" />
        <div>
          <p className="font-medium text-blue-800 dark:text-blue-300 text-sm">{t('act.offlineLimitTitle')}</p>
          <p className="text-xs text-blue-700/90 dark:text-blue-200/80">{t('act.offlineLimit')}</p>
        </div>
      </div>
      <div className="space-y-4">
        <Field label={t('act.offlineDevice')}><Input value={deviceBindingId} onChange={(e) => setDeviceBindingId(e.target.value)} placeholder="device-binding-id" /></Field>
        <Field label={t('act.offlineExpiry')}><Input type="datetime-local" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- Verify modal
function VerifyModal({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const toast = useToast();
  const [token, setToken] = useState('');
  const [result, setResult] = useState<any>(null);
  const [busy, setBusy] = useState(false);

  const verify = async () => {
    setBusy(true); setResult(null);
    try { setResult(await api.post('/activator/verify', { token: token.trim() })); }
    catch (e) { toast.push('error', e instanceof ApiError ? e.message : t('common.error')); }
    finally { setBusy(false); }
  };

  return (
    <Modal open onClose={onClose} title={t('act.verify')} wide
      footer={<><Button variant="ghost" onClick={onClose}>{t('common.close')}</Button><Button loading={busy} icon={<ShieldCheck className="h-4 w-4" />} onClick={verify}>{t('act.verify')}</Button></>}>
      <Field label={t('act.verify')} hint={t('act.verifyHint')}>
        <Textarea rows={5} value={token} onChange={(e) => setToken(e.target.value)} placeholder='{"format":"tipa-offline-license", ...}' />
      </Field>
      {result && (
        <div className="mt-4 rounded-xl border hairline p-4 text-sm space-y-2">
          {result.ok === false || !result.signatureValid ? (
            <p className="flex items-center gap-2 font-medium text-red-600 dark:text-red-400"><ShieldAlert className="h-5 w-5" /> {t('act.signatureBad')}{result.error ? ` (${result.error})` : ''}</p>
          ) : (
            <>
              <p className="flex items-center gap-2 font-medium text-primary"><ShieldCheck className="h-5 w-5" /> {t('act.signatureValid')}</p>
              <p><span className="muted">{t('act.verify')}:</span> {result.verdict === 'valid'
                ? <Badge tone="green">{t('act.verifyValid')}</Badge>
                : <Badge tone="red">{t('act.verifyInvalid')}</Badge>}</p>
              <p className="muted text-xs">kid: <code>{result.kid}</code> · type: {result.type} · {result.expired ? t('status.expired') : ''}</p>
              {result.liveStatus != null && <p><span className="muted">{t('act.liveStatus')}:</span> <LicenseStatusBadge s={result.liveStatus} /></p>}
              <pre className="mt-2 max-h-40 overflow-auto rounded bg-slate-50 dark:bg-slate-800 p-2 text-[11px]">{JSON.stringify(result.claims, null, 2)}</pre>
            </>
          )}
        </div>
      )}
    </Modal>
  );
}
