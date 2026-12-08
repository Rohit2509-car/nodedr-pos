'use client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/queryKeys';
import type { ShopSettings, User } from '@/lib/types';

export interface AuthStatus {
  onboarded: boolean;
  hasAdmin: boolean;
  shopName: string;
  currency: string;
  currencySymbol: string;
}

export interface AuthMeResponse {
  user: User;
  shop: Partial<ShopSettings> | null;
}

export function useAuthStatus() {
  return useQuery({
    queryKey: queryKeys.authStatus,
    queryFn: () => api<AuthStatus>('/auth/status'),
    staleTime: 10_000,
  });
}

export function useAuth(enabled = true) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: queryKeys.authMe,
    queryFn: () => api<AuthMeResponse>('/auth/me'),
    enabled,
    retry: false,
    staleTime: 30_000,
  });

  const logout = async () => {
    await api('/auth/logout', { method: 'POST' });
    qc.clear();
  };

  return {
    ...query,
    user: query.data?.user ?? null,
    shop: query.data?.shop ?? null,
    logout,
  };
}
