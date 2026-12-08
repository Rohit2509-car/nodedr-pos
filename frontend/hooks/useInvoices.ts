'use client';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/queryKeys';
import type { Invoice } from '@/lib/types';

export function useInvoices(search = '') {
  return useQuery({
    queryKey: queryKeys.invoices(search),
    queryFn: () => api<{ invoices: Invoice[] }>(`/invoices?q=${encodeURIComponent(search)}`),
  });
}

export function useInvoiceSummary() {
  return useQuery({
    queryKey: queryKeys.invoiceSummary,
    queryFn: () =>
      api<{
        todayRevenue: number;
        todayOrders: number;
        todayProfit: number;
        monthRevenue: number;
        monthOrders: number;
        totalRevenue: number;
        totalDue: number;
        totalInvoices: number;
        lowStockCount: number;
      }>('/invoices/summary'),
  });
}

export function useInvoiceAnalytics(days = 14) {
  return useQuery({
    queryKey: queryKeys.invoiceAnalytics(days),
    queryFn: () =>
      api<{
        daily: Array<{ date: string; revenue: number; tax: number; count: number }>;
        paymentMix: Array<{ method: string; total: number }>;
        topProducts: Array<{ name: string; qty: number; revenue: number }>;
      }>(`/invoices/analytics?days=${days}`),
  });
}
