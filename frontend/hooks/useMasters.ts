'use client';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/queryKeys';

export function useMastersSummary() {
  return useQuery({
    queryKey: queryKeys.mastersSummary,
    queryFn: () => api<{ taxCodes: number; pinCodes: number; ifscCodes: number }>('/masters/summary'),
  });
}
