import type { ShopSettings, User, UserPermissions } from './types';

export function hasPerm(user: User | null | undefined, perm: keyof UserPermissions): boolean {
  if (!user) return false;
  if (user.role === 'admin') return true;
  if (user.role === 'franchisor') return false;
  return Boolean(user.permissions?.[perm]);
}

export function isStaff(user: User | null | undefined): boolean {
  return Boolean(user && user.role !== 'franchisor');
}

export function isAdmin(user: User | null | undefined): boolean {
  return Boolean(user && user.role === 'admin');
}

export function canSeeBranches(
  user: User | null | undefined,
  shop: Partial<ShopSettings> | null | undefined
): boolean {
  if (!user) return false;
  return shop?.syncRole === 'hub' && (user.role === 'admin' || user.role === 'franchisor');
}
