import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { api, ApiError } from '../lib/api';
import { Card, CardHeader, Button, Input, Field, useToast } from '../components/ui';
import { PageHeader, RoleBadge } from '../components/common';
import { useI18n } from '../i18n/I18nContext';
import { useAuth } from '../auth/AuthContext';

export default function Profile() {
  const { t } = useI18n();
  const { user } = useAuth();
  const toast = useToast();
  const [cur, setCur] = useState('');
  const [nw, setNw] = useState('');
  const [nw2, setNw2] = useState('');

  const mut = useMutation({
    mutationFn: () => api.post('/auth/change-password', { currentPassword: cur, newPassword: nw }),
    onSuccess: () => { toast.push('success', t('profile.changePassword') + ' ✓'); setCur(''); setNw(''); setNw2(''); },
    onError: (e) => toast.push('error', e instanceof ApiError ? e.message : t('common.error')),
  });

  return (
    <div>
      <PageHeader title={t('nav.profile')} />
      <div className="grid gap-4 lg:grid-cols-2 max-w-4xl">
        <Card>
          <CardHeader title={t('nav.profile')} />
          <div className="p-5 space-y-4">
            <div className="flex items-center gap-4">
              <div className="grid h-14 w-14 place-items-center rounded-full bg-primary text-white text-xl font-semibold">{(user?.displayName || user?.username)?.[0]?.toUpperCase()}</div>
              <div>
                <p className="font-semibold text-lg">{user?.displayName || user?.username}</p>
                <p className="text-sm muted">@{user?.username}</p>
              </div>
            </div>
            <div className="flex items-center justify-between border-t hairline pt-4">
              <span className="text-sm muted">{t('user.role')}</span>
              {user && <RoleBadge role={user.role} />}
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader title={t('profile.changePassword')} />
          <form className="p-5 space-y-4" onSubmit={(e) => { e.preventDefault(); if (nw !== nw2) { toast.push('error', '≠'); return; } mut.mutate(); }}>
            <Field label={t('profile.current')}><Input type="password" value={cur} onChange={(e) => setCur(e.target.value)} required /></Field>
            <Field label={t('profile.new')} hint="≥ 8"><Input type="password" value={nw} onChange={(e) => setNw(e.target.value)} required minLength={8} /></Field>
            <Field label={t('profile.new')}><Input type="password" value={nw2} onChange={(e) => setNw2(e.target.value)} required /></Field>
            <Button type="submit" loading={mut.isPending} disabled={!cur || nw.length < 8 || nw !== nw2}>{t('common.save')}</Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
