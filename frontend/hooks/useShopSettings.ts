'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/queryKeys';
import type { ShopSettings } from '@/lib/types';

export function useShopSettings(enabled = true) {
  return useQuery({
    queryKey: queryKeys.settings,
    queryFn: () => api<{ settings: ShopSettings }>('/settings'),
    enabled,
  });
}

export function useUpdateShopSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Partial<ShopSettings> & { smtpPass?: string; hubToken?: string }) =>
      api<{ settings: ShopSettings }>('/settings', { method: 'PUT', body }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.settings });
      qc.invalidateQueries({ queryKey: queryKeys.authMe });
      qc.invalidateQueries({ queryKey: queryKeys.authStatus });
    },
  });
}
