import { Fragment } from 'react';
import { Check, Minus } from 'lucide-react';
import { Card, CardHeader } from '../components/ui';
import { PageHeader } from '../components/common';
import { useI18n } from '../i18n/I18nContext';

// Mirror of backend ROLE_PERMISSIONS (display only — the backend is the authority).
const GROUPS: { group: string; perms: string[] }[] = [
  { group: 'Users', perms: ['users.view', 'users.create', 'users.update', 'users.disable', 'users.reset_session'] },
  { group: 'Roles', perms: ['roles.view', 'roles.manage'] },
  { group: 'Devices', perms: ['devices.view', 'devices.register', 'devices.update', 'devices.delete', 'devices.assign'] },
  { group: 'Live Screen', perms: ['live_screen.view', 'live_screen.control', 'live_screen.takeover'] },
  { group: 'Accounts', perms: ['accounts.view', 'accounts.create', 'accounts.update', 'accounts.delete', 'accounts.restore'] },
  { group: 'Secrets', perms: ['account_secrets.reveal', 'account_secrets.copy', 'account_secrets.export'] },
  { group: 'Import / Export', perms: ['import_export.import', 'import_export.export'] },
  { group: 'Logs', perms: ['logs.view_activity', 'logs.view_audit'] },
  { group: 'Settings', perms: ['settings.view', 'settings.update'] },
  { group: 'System', perms: ['system.backup', 'system.restore', 'system.monitor'] },
];

const ADMIN = new Set(['users.view', 'users.create', 'users.update', 'users.disable', 'users.reset_session', 'roles.view', 'devices.view', 'devices.register', 'devices.update', 'devices.delete', 'devices.assign', 'live_screen.view', 'live_screen.control', 'live_screen.takeover', 'accounts.view', 'accounts.create', 'accounts.update', 'accounts.delete', 'accounts.restore', 'account_secrets.reveal', 'account_secrets.copy', 'account_secrets.export', 'import_export.import', 'import_export.export', 'logs.view_activity', 'logs.view_audit', 'settings.view', 'settings.update', 'system.monitor']);
const CUSTOMER = new Set(['devices.view', 'live_screen.view', 'live_screen.control', 'accounts.view', 'accounts.create', 'accounts.update', 'accounts.delete', 'accounts.restore', 'account_secrets.reveal', 'account_secrets.copy', 'import_export.import', 'import_export.export', 'settings.view']);

function has(role: 'super_admin' | 'admin' | 'customer', perm: string) {
  if (role === 'super_admin') return true;
  if (role === 'admin') return ADMIN.has(perm);
  return CUSTOMER.has(perm);
}

function Mark({ on }: { on: boolean }) {
  return on
    ? <Check className="h-4 w-4 text-primary mx-auto" />
    : <Minus className="h-4 w-4 text-slate-300 dark:text-slate-600 mx-auto" />;
}

export default function Roles() {
  const { t } = useI18n();
  return (
    <div>
      <PageHeader title={t('nav.roles')} desc={t('dev.adapterNotVerified') && ''} />
      <Card>
        <CardHeader title={t('nav.roles')} subtitle="Super Admin · Admin · Customer" />
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b hairline muted">
              <th className="px-5 py-3 text-left font-medium">Permission</th>
              <th className="px-5 py-3 font-medium">{t('role.super_admin')}</th>
              <th className="px-5 py-3 font-medium">{t('role.admin')}</th>
              <th className="px-5 py-3 font-medium">{t('role.customer')}</th>
            </tr></thead>
            <tbody>
              {GROUPS.map((g) => (
                <Fragment key={g.group}>
                  <tr className="surface-2"><td colSpan={4} className="px-5 py-2 text-xs font-semibold uppercase tracking-wide muted">{g.group}</td></tr>
                  {g.perms.map((p) => (
                    <tr key={p} className="border-b hairline">
                      <td className="px-5 py-2.5 font-mono text-xs">{p}</td>
                      <td className="px-5 py-2.5"><Mark on={has('super_admin', p)} /></td>
                      <td className="px-5 py-2.5"><Mark on={has('admin', p)} /></td>
                      <td className="px-5 py-2.5"><Mark on={has('customer', p)} /></td>
                    </tr>
                  ))}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
