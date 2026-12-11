import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Search, Lock, Unlock, Ban, RotateCcw } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { UserRow, Role } from '../lib/types';
import { Card, Button, Input, Select, Field, Modal, Spinner, ErrorState, EmptyState, useToast } from '../components/ui';
import { PageHeader, StatusBadge, RoleBadge, fmtDate } from '../components/common';
import { useI18n } from '../i18n/I18nContext';
import { useAuth } from '../auth/AuthContext';

export default function UsersPage() {
  const { t, lang } = useI18n();
  const { can, user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [addOpen, setAddOpen] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery<{ items: UserRow[] }>({
    queryKey: ['users', search, role], queryFn: () => api.get(`/users?search=${encodeURIComponent(search)}&role=${role}`),
  });

  const status = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => api.post(`/users/${id}/status`, { status }),
    onSuccess: () => { toast.push('success', 'OK'); qc.invalidateQueries({ queryKey: ['users'] }); },
    onError: (e) => toast.push('error', e instanceof ApiError ? e.message : t('common.error')),
  });
  const resetSessions = useMutation({
    mutationFn: (id: string) => api.post(`/users/${id}/reset-sessions`),
    onSuccess: () => toast.push('success', t('user.resetSessions') + ' ✓'),
    onError: (e) => toast.push('error', e instanceof ApiError ? e.message : t('common.error')),
  });

  return (
    <div>
      <PageHeader title={t('nav.users')} action={can('users.create') ? <Button icon={<Plus className="h-4 w-4" />} onClick={() => setAddOpen(true)}>{t('user.create')}</Button> : undefined} />
      <Card className="mb-4 p-4">
        <div className="flex flex-wrap gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input className="pl-9" placeholder={t('common.search')} value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <Select value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="">{t('common.all')} · {t('user.role')}</option>
            <option value="super_admin">{t('role.super_admin')}</option>
            <option value="admin">{t('role.admin')}</option>
            <option value="customer">{t('role.customer')}</option>
          </Select>
        </div>
      </Card>
      <Card>
        {isLoading ? <Spinner /> :
         isError ? <ErrorState message={t('common.error')} onRetry={() => refetch()} /> :
         !data!.items.length ? <EmptyState title={t('common.empty')} /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b hairline text-left muted">
                <th className="px-5 py-3 font-medium">{t('user.displayName')}</th>
                <th className="px-5 py-3 font-medium">{t('user.role')}</th>
                <th className="px-5 py-3 font-medium">{t('common.status')}</th>
                <th className="px-5 py-3 font-medium">{t('user.lastLogin')}</th>
                <th className="px-5 py-3 font-medium text-right">{t('common.actions')}</th>
              </tr></thead>
              <tbody className="divide-y hairline">
                {data!.items.map((u) => {
                  const self = u.id === user?.id;
                  return (
                    <tr key={u.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-5 py-3"><p className="font-medium">{u.displayName || u.username}</p><p className="text-xs muted">@{u.username}</p></td>
                      <td className="px-5 py-3"><RoleBadge role={u.role} /></td>
                      <td className="px-5 py-3"><StatusBadge kind="user" value={u.status} /></td>
                      <td className="px-5 py-3 muted text-xs">{fmtDate(u.lastLoginAt, lang)}</td>
                      <td className="px-5 py-3">
                        <div className="flex justify-end gap-1">
                          {can('users.reset_session') && <button title={t('user.resetSessions')} onClick={() => resetSessions.mutate(u.id)} className="rounded-lg p-1.5 text-slate-400 hover:text-info"><RotateCcw className="h-4 w-4" /></button>}
                          {can('users.disable') && !self && (
                            u.status === 'active'
                              ? <>
                                  <button title={t('user.lock')} onClick={() => status.mutate({ id: u.id, status: 'locked' })} className="rounded-lg p-1.5 text-slate-400 hover:text-warning"><Lock className="h-4 w-4" /></button>
                                  <button title={t('user.disable')} onClick={() => { if (confirm(t('user.disable') + '?')) status.mutate({ id: u.id, status: 'disabled' }); }} className="rounded-lg p-1.5 text-slate-400 hover:text-danger"><Ban className="h-4 w-4" /></button>
                                </>
                              : <button title={t('user.unlock')} onClick={() => status.mutate({ id: u.id, status: 'active' })} className="rounded-lg p-1.5 text-slate-400 hover:text-primary"><Unlock className="h-4 w-4" /></button>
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
      </Card>
      {addOpen && <CreateUserModal myRole={user!.role} onClose={() => setAddOpen(false)} onSaved={() => { setAddOpen(false); qc.invalidateQueries({ queryKey: ['users'] }); }} />}
    </div>
  );
}

function CreateUserModal({ myRole, onClose, onSaved }: { myRole: Role; onClose: () => void; onSaved: () => void }) {
  const { t } = useI18n();
  const toast = useToast();
  const [f, setF] = useState({ username: '', displayName: '', email: '', password: '', role: 'customer' as Role });
  const roles: Role[] = myRole === 'super_admin' ? ['customer', 'admin', 'super_admin'] : ['customer', 'admin'];
  const mut = useMutation({
    mutationFn: () => api.post('/users', f),
    onSuccess: () => { toast.push('success', t('common.create') + ' ✓'); onSaved(); },
    onError: (e) => toast.push('error', e instanceof ApiError ? e.message : t('common.error')),
  });
  return (
    <Modal open onClose={onClose} title={t('user.create')} footer={<>
      <Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
      <Button loading={mut.isPending} disabled={!f.username.trim() || f.password.length < 8} onClick={() => mut.mutate()}>{t('common.save')}</Button>
    </>}>
      <Field label={t('login.username')}><Input value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} autoFocus /></Field>
      <Field label={t('user.displayName')}><Input value={f.displayName} onChange={(e) => setF({ ...f, displayName: e.target.value })} /></Field>
      <Field label="Email"><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
      <Field label={t('login.password')} hint="≥ 8"><Input type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
      <Field label={t('user.role')}>
        <Select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Role })}>
          {roles.map((r) => <option key={r} value={r}>{t(`role.${r}`)}</option>)}
        </Select>
      </Field>
    </Modal>
  );
}
