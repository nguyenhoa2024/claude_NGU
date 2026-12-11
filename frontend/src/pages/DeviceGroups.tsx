import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, Boxes } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { Card, Button, Input, Modal, Field, Spinner, EmptyState, useToast } from '../components/ui';
import { PageHeader } from '../components/common';
import { useI18n } from '../i18n/I18nContext';
import { useAuth } from '../auth/AuthContext';

export default function DeviceGroups() {
  const { t } = useI18n();
  const { can } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');

  const { data, isLoading } = useQuery<{ items: { id: string; name: string; deviceCount: number }[] }>({
    queryKey: ['groups'], queryFn: () => api.get('/devices/groups/all'),
  });

  const create = useMutation({
    mutationFn: () => api.post('/devices/groups', { name }),
    onSuccess: () => { toast.push('success', 'OK'); setOpen(false); setName(''); qc.invalidateQueries({ queryKey: ['groups'] }); },
    onError: (e) => toast.push('error', e instanceof ApiError ? e.message : t('common.error')),
  });
  const del = useMutation({
    mutationFn: (id: string) => api.del(`/devices/groups/${id}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['groups'] }); },
    onError: (e) => toast.push('error', e instanceof ApiError ? e.message : t('common.error')),
  });

  return (
    <div>
      <PageHeader title={t('nav.deviceGroups')} action={can('devices.update') ? <Button icon={<Plus className="h-4 w-4" />} onClick={() => setOpen(true)}>{t('common.create')}</Button> : undefined} />
      {isLoading ? <Spinner /> : !data?.items.length ? (
        <Card><EmptyState title={t('common.empty')} /></Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {data.items.map((g) => (
            <Card key={g.id} className="p-5">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="grid h-10 w-10 place-items-center rounded-lg bg-primary-light text-primary-700 dark:bg-primary/15 dark:text-green-300"><Boxes className="h-5 w-5" /></div>
                  <div>
                    <p className="font-semibold">{g.name}</p>
                    <p className="text-xs muted">{g.deviceCount} {t('nav.devices').toLowerCase()}</p>
                  </div>
                </div>
                {can('devices.update') && (
                  <button onClick={() => { if (confirm(t('common.delete') + '?')) del.mutate(g.id); }} className="rounded-lg p-1.5 text-slate-400 hover:text-danger"><Trash2 className="h-4 w-4" /></button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title={t('common.create')} footer={<>
        <Button variant="ghost" onClick={() => setOpen(false)}>{t('common.cancel')}</Button>
        <Button loading={create.isPending} disabled={!name.trim()} onClick={() => create.mutate()}>{t('common.save')}</Button>
      </>}>
        <Field label={t('common.name')}><Input value={name} onChange={(e) => setName(e.target.value)} autoFocus /></Field>
      </Modal>
    </div>
  );
}
