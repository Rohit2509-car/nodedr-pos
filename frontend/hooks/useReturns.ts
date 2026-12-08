'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/queryKeys';

export function useReturnsByInvoice(invoiceId: string | null) {
  return useQuery({
    queryKey: queryKeys.returnsByInvoice(invoiceId || ''),
    queryFn: () => api<{ returns: Array<{ id: string; totalRefund: number; refundMethod: string; reason: string; createdAt: string }> }>(`/returns/by-invoice/${invoiceId}`),
    enabled: Boolean(invoiceId),
  });
}

export function useCreateReturn() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      invoiceId: string;
      items: Array<{ invoiceItemId: string; quantity: number; restock?: boolean; serials?: string[] }>;
      refundMethod: 'CASH' | 'CREDIT';
      reason: string;
      password: string;
    }) => api('/returns', { method: 'POST', body }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['invoices'] });
      qc.invalidateQueries({ queryKey: ['products'] });
      qc.invalidateQueries({ queryKey: ['customers'] });
    },
  });
}
