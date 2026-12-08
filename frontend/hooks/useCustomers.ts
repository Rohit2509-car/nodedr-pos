'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/queryKeys';
import type { Customer } from '@/lib/types';

export function useCustomers(search = '') {
  return useQuery({
    queryKey: queryKeys.customers(search),
    queryFn: () => api<{ customers: Customer[] }>(`/customers?q=${encodeURIComponent(search)}`),
  });
}

export function useDueSummary() {
  return useQuery({
    queryKey: queryKeys.dueSummary,
    queryFn: () =>
      api<{
        totalDue: number;
        totalCredit: number;
        dueCustomerCount: number;
        totalCustomers: number;
      }>('/customers/due-summary'),
  });
}

export function useCustomerMutations() {
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: ['customers'] });

  const create = useMutation({
    mutationFn: (body: Partial<Customer>) =>
      api<{ customer: Customer }>('/customers', { method: 'POST', body }),
    onSuccess: invalidate,
  });

  const update = useMutation({
    mutationFn: ({ id, ...body }: Partial<Customer> & { id: string }) =>
      api<{ customer: Customer }>(`/customers/${id}`, { method: 'PUT', body }),
    onSuccess: invalidate,
  });

  const settleDue = useMutation({
    mutationFn: ({ id, amount, method, note }: { id: string; amount: number; method: string; note?: string }) =>
      api(`/customers/${id}/settle-due`, { method: 'POST', body: { amount, method, note } }),
    onSuccess: invalidate,
  });

  return { create, update, settleDue };
}
