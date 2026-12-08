'use client';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/queryKeys';

export function useSyncStatus(enabled = true) {
  return useQuery({
    queryKey: queryKeys.syncStatus,
    queryFn: () =>
      api<{
        syncRole: string;
        branchCode: string;
        branchName: string;
        lastSyncAt: string | null;
      }>('/sync/status'),
    enabled,
    refetchInterval: 60_000,
  });
}

export function useHealthCheck() {
  return useQuery({
    queryKey: queryKeys.health,
    queryFn: () => api<{ ok: boolean; status: string; version: string }>('/health'),
    refetchInterval: 30_000,
    retry: 0,
  });
}
