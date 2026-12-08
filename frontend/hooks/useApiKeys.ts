'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/queryKeys';

export interface ApiKeyRow {
  id: string;
  name: string;
  prefix: string;
  scopes: string[];
  webhookUrl: string;
  hasWebhookSecret: boolean;
  active: boolean;
  lastUsedAt?: string | null;
  createdBy: string;
  createdAt: string;
}

export function useApiKeys() {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: queryKeys.apiKeys,
    queryFn: () => api<{ keys: ApiKeyRow[] }>('/api-keys'),
  });

  const create = useMutation({
    mutationFn: (body: { name: string; scopes: string[]; webhookUrl?: string; webhookSecret?: string }) =>
      api<{ key: ApiKeyRow; plaintextKey: string }>('/api-keys', { method: 'POST', body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.apiKeys }),
  });

  const toggle = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) =>
      api(`/api-keys/${id}`, { method: 'PATCH', body: { active } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.apiKeys }),
  });

  const remove = useMutation({
    mutationFn: (id: string) => api(`/api-keys/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.apiKeys }),
  });

  return { ...query, create, toggle, remove };
}
