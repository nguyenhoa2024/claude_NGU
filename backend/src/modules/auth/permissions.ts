/**
 * Role-Based Access Control. Permissions are checked on the BACKEND for every
 * protected operation. The frontend only mirrors these to hide/disable controls;
 * it is never the security boundary.
 */
export type Role = 'super_admin' | 'admin' | 'customer';

export const PERMISSIONS = [
  'users.view', 'users.create', 'users.update', 'users.disable', 'users.reset_session',
  'roles.view', 'roles.manage',
  'devices.view', 'devices.register', 'devices.update', 'devices.delete', 'devices.assign',
  'live_screen.view', 'live_screen.control', 'live_screen.takeover',
  'accounts.view', 'accounts.create', 'accounts.update', 'accounts.delete', 'accounts.restore',
  'account_secrets.reveal', 'account_secrets.copy', 'account_secrets.export',
  'import_export.import', 'import_export.export',
  'packages.view', 'packages.upload', 'packages.delete',
  'licenses.view', 'licenses.create', 'licenses.update', 'licenses.revoke',
  'licenses.issue_offline', 'licenses.manage_keys', 'licenses.export',
  'logs.view_activity', 'logs.view_audit',
  'settings.view', 'settings.update',
  'system.backup', 'system.restore', 'system.monitor',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const adminPerms: Permission[] = [
  'users.view', 'users.create', 'users.update', 'users.disable', 'users.reset_session',
  'roles.view',
  'devices.view', 'devices.register', 'devices.update', 'devices.delete', 'devices.assign',
  'live_screen.view', 'live_screen.control', 'live_screen.takeover',
  'accounts.view', 'accounts.create', 'accounts.update', 'accounts.delete', 'accounts.restore',
  'account_secrets.reveal', 'account_secrets.copy', 'account_secrets.export',
  'import_export.import', 'import_export.export',
  'packages.view', 'packages.upload', 'packages.delete',
  // Licenses: admin manages licenses but NOT the signing keys (key rotation
  // is a root operation reserved for super_admin).
  'licenses.view', 'licenses.create', 'licenses.update', 'licenses.revoke',
  'licenses.issue_offline', 'licenses.export',
  'logs.view_activity', 'logs.view_audit',
  'settings.view', 'settings.update',
  'system.monitor',
];

// Customer: only their own accounts and assigned devices.
const customerPerms: Permission[] = [
  'devices.view',
  'live_screen.view', 'live_screen.control',
  'accounts.view', 'accounts.create', 'accounts.update', 'accounts.delete', 'accounts.restore',
  'account_secrets.reveal', 'account_secrets.copy',
  'import_export.import', 'import_export.export',
  'settings.view',
];

export const ROLE_PERMISSIONS: Record<Role, Set<Permission>> = {
  super_admin: new Set(PERMISSIONS), // all
  admin: new Set(adminPerms),
  customer: new Set(customerPerms),
};

export function hasPermission(role: Role, perm: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.has(perm) ?? false;
}

export function permissionsForRole(role: Role): Permission[] {
  return Array.from(ROLE_PERMISSIONS[role] ?? []);
}

/** Admin-area roles (not customer). */
export function isStaff(role: Role): boolean {
  return role === 'admin' || role === 'super_admin';
}
