import { api } from './api';
import type { Product } from './types';

export async function lookupProductByCode(code: string) {
  return api<{ found: boolean; product: Product | null }>(
    `/products/lookup?code=${encodeURIComponent(code)}`
  );
}
