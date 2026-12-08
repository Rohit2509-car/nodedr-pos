'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/queryKeys';
import type { Product } from '@/lib/types';

export function useProducts(search = '') {
  return useQuery({
    queryKey: queryKeys.products(search),
    queryFn: () => api<{ products: Product[] }>(`/products?q=${encodeURIComponent(search)}`),
  });
}

export function useLowStock() {
  return useQuery({
    queryKey: queryKeys.lowStock,
    queryFn: () => api<{ products: Product[]; count: number }>('/products/low-stock'),
    refetchInterval: 60_000,
  });
}

export function useProductMutations() {
  const qc = useQueryClient();
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['products'] });
  };

  const create = useMutation({
    mutationFn: (body: Partial<Product> & { imageDataUrl?: string }) =>
      api<{ product: Product }>('/products', { method: 'POST', body }),
    onSuccess: invalidate,
  });

  const update = useMutation({
    mutationFn: ({ id, ...body }: Partial<Product> & { id: string; stockDelta?: number; imageDataUrl?: string }) =>
      api<{ product: Product }>(`/products/${id}`, { method: 'PUT', body }),
    onSuccess: invalidate,
  });

  const remove = useMutation({
    mutationFn: (id: string) => api(`/products/${id}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  });

  return { create, update, remove };
}
