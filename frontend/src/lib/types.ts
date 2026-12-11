export type Role = 'super_admin' | 'admin' | 'customer';

export interface CurrentUser {
  id: string;
  username: string;
  displayName: string;
  role: Role;
  permissions: string[];
}

export interface Account {
  id: string;
  ownerUserId: string;
  ownerUsername?: string;
  uid: string;
  mail: string;
  geo: string;
  note: string;
  status: 'active' | 'inactive' | 'error';
  hasPassword: boolean;
  hasCookie: boolean;
  hasToken: boolean;
  hasPassmail: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface Package {
  id: string;
  name: string;
  bundleId: string;
  version: string;
  build: string;
  minOs: string;
  platforms: string[];
  sizeBytes: number;
  sha256: string;
  checksumOk: boolean;
  originalFilename: string;
  metadata: Record<string, unknown>;
  uploadedBy: string | null;
  uploaderName?: string;
  archived: boolean;
  createdAt: string;
}

export interface Device {
  id: string;
  deviceUid: string;
  name: string;
  model: string | null;
  iosVersion: string | null;
  ipLan: string | null;
  status: 'online' | 'offline' | 'connecting' | 'busy' | 'error' | 'unauthorized' | 'unknown';
  groupId: string | null;
  groupName: string | null;
  lastSeenAt: string | null;
  note: string;
  apiPort?: number;
  screenW?: number | null;
  screenH?: number | null;
  battery?: number | null;
  assignedCount?: number;
  createdAt: string;
}

export interface UserRow {
  id: string;
  username: string;
  displayName: string;
  email: string | null;
  role: Role;
  status: 'active' | 'locked' | 'disabled';
  lastLoginAt: string | null;
  createdAt: string;
}

export interface AdapterInfo {
  name: string;
  verified: boolean;
  note: string;
  capabilities: Record<string, boolean>;
}

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}
