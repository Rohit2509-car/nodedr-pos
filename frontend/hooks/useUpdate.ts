'use client';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/queryKeys';

export function useUpdate() {
  return useQuery({
    queryKey: queryKeys.update,
    queryFn: () =>
      api<{
        currentVersion: string;
        latestVersion: string;
        updateAvailable: boolean;
        releaseNotesUrl: string;
      }>('/update'),
    staleTime: 5 * 60_000,
  });
}
