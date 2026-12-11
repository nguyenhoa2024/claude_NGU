import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Search, Trash2, Users as UsersIcon, AlertTriangle, RefreshCw, Radar, CheckCircle2 } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { Device, AdapterInfo } from '../lib/types';
import { Card, Button, Input, Select, Field, Modal, Spinner, ErrorState, EmptyState, useToast, Badge } from '../components/ui';
import { PageHeader, StatusBadge, fmtDate } from '../components/common';
import { useI18n } from '../i18n/I18nContext';
import { useAuth } from '../auth/AuthContext';

export default function Devices() {
  const { t, lang } = useI18n();
  const { can, user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const [assignDev, setAssignDev] = useState<Device | null>(null);

  const { data: adapter } = useQuery<AdapterInfo>({ queryKey: ['adapter'], queryFn: () => api.get('/devices/adapter') });
  const { data, isLoading, isError, refetch } = useQuery<{ items: Device[] }>({
    queryKey: ['devices', search, status],
    queryFn: () => api.get(`/devices?search=${encodeURIComponent(search)}&status=${status}`),
  });

  const del = useMutation({
    mutationFn: (id: string) => api.del(`/devices/${id}`),
    onSuccess: () => { toast.push('success', 'OK'); qc.invalidateQueries({ queryKey: ['devices'] }); },
    onError: (e) => toast.push('error', e instanceof ApiError ? e.message : t('common.error')),
  });
  const connect = useMutation({
    mutationFn: (id: string) => api.post(`/devices/${id}/connect`),
    onSuccess: (d: any) => { toast.push(d.live?.online ? 'success' : 'error', d.live?.online ? `online · ${d.battery ?? '?'}%` : 'offline'); qc.invalidateQueries({ queryKey: ['devices'] }); },
    onError: (e) => toast.push('error', e instanceof ApiError ? e.message : t('common.error')),
  });

  const isAdmin = user?.role !== 'customer';

  return (
    <div>
      <PageHeader
        title={isAdmin ? t('nav.devices') : t('nav.myDevices')}
        action={isAdmin && can('devices.register') ? (
          <div className="flex gap-2">
            <Button variant="outline" icon={<Radar className="h-4 w-4" />} onClick={() => setScanOpen(true)}>{t('dev.scan')}</Button>
            <Button icon={<Plus className="h-4 w-4" />} onClick={() => setAddOpen(true)}>{t('dev.register')}</Button>
          </div>
        ) : undefined}
      />

      {adapter && !adapter.verified && (
        <div className="mb-4 flex items-start gap-3 rounded-xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-200">
          <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
          <span>{t('dev.adapterNotVerified')}</span>
        </div>
      )}

      <Card className="mb-4 p-4">
        <div className="flex flex-wrap gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input className="pl-9" placeholder={`${t('common.search')} Device ID / ${t('common.name')}…`} value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <Select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">{t('common.all')} · {t('common.status')}</option>
            {['online', 'offline', 'connecting', 'busy', 'error', 'unauthorized', 'unknown'].map((s) => <option key={s} value={s}>{t(`status.${s}`)}</option>)}
          </Select>
        </div>
      </Card>

      <Card>
        {isLoading ? <Spinner /> :
         isError ? <ErrorState message={t('common.error')} onRetry={() => refetch()} /> :
         data!.items.length === 0 ? <EmptyState title={t('common.empty')} hint={isAdmin ? t('dev.register') : undefined} /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b hairline text-left muted">
                <th className="px-5 py-3 font-medium">{t('dev.deviceId')}</th>
                <th className="px-5 py-3 font-medium">{t('dev.model')}</th>
                <th className="px-5 py-3 font-medium">{t('common.status')}</th>
                <th className="px-5 py-3 font-medium">{t('dev.group')}</th>
                {isAdmin && <th className="px-5 py-3 font-medium">{t('dev.assigned')}</th>}
                <th className="px-5 py-3 font-medium">{t('dev.lastSeen')}</th>
                {isAdmin && <th className="px-5 py-3 font-medium text-right">{t('common.actions')}</th>}
              </tr></thead>
              <tbody className="divide-y hairline">
                {data!.items.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-5 py-3">
                      <p className="font-medium">{d.name || d.deviceUid}</p>
                      <p className="text-xs muted font-mono">{d.deviceUid}</p>
                    </td>
                    <td className="px-5 py-3 muted">{d.model ? `${d.model}${d.iosVersion ? ' · iOS ' + d.iosVersion : ''}` : t('common.notAvailable')}</td>
                    <td className="px-5 py-3"><StatusBadge kind="device" value={d.status} /></td>
                    <td className="px-5 py-3">{d.groupName ? <Badge tone="gray">{d.groupName}</Badge> : <span className="muted text-xs">—</span>}</td>
                    {isAdmin && <td className="px-5 py-3 muted">{d.assignedCount ?? 0}</td>}
                    <td className="px-5 py-3 muted text-xs">{d.lastSeenAt ? fmtDate(d.lastSeenAt, lang) : t('common.notAvailable')}</td>
                    {isAdmin && (
                      <td className="px-5 py-3">
                        <div className="flex justify-end gap-1">
                          <button onClick={() => connect.mutate(d.id)} title="Connect / refresh" className="rounded-lg p-1.5 text-slate-400 hover:text-primary hover:bg-primary-light/50"><RefreshCw className={`h-4 w-4 ${connect.isPending ? 'animate-spin' : ''}`} /></button>
                          {can('devices.assign') && (
                            <button onClick={() => setAssignDev(d)} className="rounded-lg p-1.5 text-slate-400 hover:text-primary hover:bg-primary-light/50" aria-label={t('dev.assign')}><UsersIcon className="h-4 w-4" /></button>
                          )}
                          {can('devices.delete') && (
                            <button onClick={() => { if (confirm(t('common.delete') + '?')) del.mutate(d.id); }} className="rounded-lg p-1.5 text-slate-400 hover:text-danger hover:bg-red-50 dark:hover:bg-red-500/10" aria-label={t('common.delete')}><Trash2 className="h-4 w-4" /></button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {addOpen && <RegisterModal onClose={() => setAddOpen(false)} onSaved={() => { setAddOpen(false); qc.invalidateQueries({ queryKey: ['devices'] }); }} />}
      {scanOpen && <ScanModal onClose={() => setScanOpen(false)} onRegistered={() => qc.invalidateQueries({ queryKey: ['devices'] })} />}
      {assignDev && <AssignModal device={assignDev} onClose={() => setAssignDev(null)} onSaved={() => { setAssignDev(null); qc.invalidateQueries({ queryKey: ['devices'] }); }} />}
    </div>
  );
}

function RegisterModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { t } = useI18n();
  const toast = useToast();
  const [f, setF] = useState({ deviceUid: '', name: '', model: '', iosVersion: '', ipLan: '', apiPort: '46952', note: '' });
  const mut = useMutation({
    mutationFn: () => api.post('/devices', f),
    onSuccess: () => { toast.push('success', t('common.create') + ' ✓'); onSaved(); },
    onError: (e) => toast.push('error', e instanceof ApiError ? e.message : t('common.error')),
  });
  return (
    <Modal open onClose={onClose} title={t('dev.register')} footer={<>
      <Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
      <Button loading={mut.isPending} disabled={!f.deviceUid.trim()} onClick={() => mut.mutate()}>{t('common.save')}</Button>
    </>}>
      <Field label={t('dev.deviceId')}><Input value={f.deviceUid} onChange={(e) => setF({ ...f, deviceUid: e.target.value })} autoFocus /></Field>
      <Field label={t('common.name')}><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Model"><Input value={f.model} onChange={(e) => setF({ ...f, model: e.target.value })} /></Field>
        <Field label="iOS"><Input value={f.iosVersion} onChange={(e) => setF({ ...f, iosVersion: e.target.value })} /></Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="IP LAN" hint="192.168.x.x"><Input value={f.ipLan} onChange={(e) => setF({ ...f, ipLan: e.target.value })} /></Field>
        <Field label="API Port" hint="XXTouch = 46952"><Input value={f.apiPort} onChange={(e) => setF({ ...f, apiPort: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}

function AssignModal({ device, onClose, onSaved }: { device: Device; onClose: () => void; onSaved: () => void }) {
  const { t } = useI18n();
  const toast = useToast();
  const { data: customers } = useQuery<{ items: { id: string; username: string; displayName: string }[] }>({ queryKey: ['customers'], queryFn: () => api.get('/users/customers') });
  const { data: current } = useQuery<{ items: { userId: string }[] }>({ queryKey: ['assign', device.id], queryFn: () => api.get(`/devices/${device.id}/assignments`) });
  const [sel, setSel] = useState<Set<string> | null>(null);
  const selected = sel ?? new Set(current?.items.map((x) => x.userId) ?? []);

  const mut = useMutation({
    mutationFn: () => api.put(`/devices/${device.id}/assignments`, { userIds: [...selected] }),
    onSuccess: () => { toast.push('success', 'OK'); onSaved(); },
    onError: (e) => toast.push('error', e instanceof ApiError ? e.message : t('common.error')),
  });

  const toggle = (id: string) => {
    const n = new Set(selected);
    n.has(id) ? n.delete(id) : n.add(id);
    setSel(n);
  };

  return (
    <Modal open onClose={onClose} title={`${t('dev.assign')} — ${device.name || device.deviceUid}`} footer={<>
      <Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
      <Button loading={mut.isPending} onClick={() => mut.mutate()}>{t('common.save')} ({selected.size})</Button>
    </>}>
      <div className="max-h-72 overflow-y-auto space-y-1">
        {customers?.items.length ? customers.items.map((c) => (
          <label key={c.id} className="flex items-center gap-3 rounded-lg px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
            <input type="checkbox" checked={selected.has(c.id)} onChange={() => toggle(c.id)} className="h-4 w-4 accent-primary" />
            <div><p className="text-sm font-medium">{c.displayName || c.username}</p><p className="text-xs muted">@{c.username}</p></div>
          </label>
        )) : <EmptyState title={t('common.empty')} />}
      </div>
    </Modal>
  );
}

function ScanModal({ onClose, onRegistered }: { onClose: () => void; onRegistered: () => void }) {
  const { t } = useI18n();
  const toast = useToast();
  const [subnet, setSubnet] = useState('');
  const [results, setResults] = useState<any[] | null>(null);
  const [registering, setRegistering] = useState<string | null>(null);

  const scan = useMutation({
    mutationFn: () => api.post('/devices/discover', subnet.trim() ? { subnet: subnet.trim() } : {}),
    onSuccess: (d: any) => { setResults(d.items); if (!d.items.length) toast.push('info', `0 / ${d.scanned}`); },
    onError: (e) => toast.push('error', e instanceof ApiError ? e.message : t('common.error')),
  });

  const register = async (dev: any) => {
    setRegistering(dev.deviceUid);
    try {
      await api.post('/devices', { deviceUid: dev.deviceUid, name: dev.name, ipLan: dev.ip, apiPort: dev.port, model: dev.model, iosVersion: dev.iosVersion });
      toast.push('success', `${dev.name} ✓`);
      setResults((r) => r?.map((x) => (x.deviceUid === dev.deviceUid ? { ...x, alreadyRegistered: true } : x)) ?? null);
      onRegistered();
    } catch (e) { toast.push('error', e instanceof ApiError ? e.message : t('common.error')); }
    finally { setRegistering(null); }
  };

  return (
    <Modal open onClose={onClose} wide title={t('dev.scan')} footer={<>
      <Button variant="ghost" onClick={onClose}>{t('common.close')}</Button>
      <Button loading={scan.isPending} icon={<Radar className="h-4 w-4" />} onClick={() => scan.mutate()}>{t('dev.scanStart')}</Button>
    </>}>
      <Field label={t('dev.subnet')} hint="VD: 192.168.6 — để trống sẽ tự dùng subnet của máy chủ">
        <Input value={subnet} onChange={(e) => setSubnet(e.target.value)} placeholder="192.168.6" />
      </Field>
      {scan.isPending && <p className="text-sm muted">{t('dev.scanning')}…</p>}
      {results && (
        results.length === 0 ? <EmptyState title={t('common.empty')} /> : (
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {results.map((d) => (
              <div key={d.deviceUid} className="flex items-center justify-between gap-3 rounded-lg surface-2 px-4 py-3">
                <div className="min-w-0">
                  <p className="font-medium text-sm truncate">{d.model || d.name} <span className="muted font-mono text-xs">· {d.ip}</span></p>
                  <p className="text-xs muted">iOS {d.iosVersion ?? '?'} · {d.battery ?? '?'}% · {d.deviceUid.slice(0, 12)}…</p>
                </div>
                {d.alreadyRegistered
                  ? <span className="inline-flex items-center gap-1 text-xs text-primary"><CheckCircle2 className="h-4 w-4" />{t('dev.registered')}</span>
                  : <Button size="sm" loading={registering === d.deviceUid} onClick={() => register(d)}>{t('dev.register')}</Button>}
              </div>
            ))}
          </div>
        )
      )}
    </Modal>
  );
}
