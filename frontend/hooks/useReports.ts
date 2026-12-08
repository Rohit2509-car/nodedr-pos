'use client';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/queryKeys';

export function useReportsOverview(from?: string, to?: string) {
  const qs = new URLSearchParams();
  if (from) qs.set('from', from);
  if (to) qs.set('to', to);
  return useQuery({
    queryKey: queryKeys.reportsOverview(from, to),
    queryFn: () =>
      api<{
        summary: {
          from: string;
          to: string;
          invoiceCount: number;
          revenue: number;
          tax: number;
          discounts: number;
          refunds: number;
          cogs: number;
          grossProfit: number;
          avgOrderValue: number;
        };
        daily: Array<{ date: string; revenue: number; tax: number; count: number }>;
        taxBuckets: Array<{ label: string; total: number }>;
      }>(`/reports/overview?${qs.toString()}`),
  });
}

export function useReportsCompare(from?: string, to?: string) {
  const qs = new URLSearchParams();
  if (from) qs.set('from', from);
  if (to) qs.set('to', to);
  return useQuery({
    queryKey: queryKeys.reportsCompare(from, to),
    queryFn: () =>
      api<{
        current: { revenue: number; grossProfit: number; invoiceCount: number };
        previous: { revenue: number; grossProfit: number; invoiceCount: number };
        deltas: { revenuePct: number; profitPct: number; ordersPct: number };
      }>(`/reports/compare?${qs.toString()}`),
  });
}
