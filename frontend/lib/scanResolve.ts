import { api } from './api';
import type { Customer, Product } from './types';

export type ScanResolution =
  | { kind: 'product'; product: Product }
  | { kind: 'serial'; serialUnit: { serial: string; product: Product } }
  | { kind: 'customer'; customer: Customer };

export async function resolveScannedCode(code: string): Promise<ScanResolution> {
  return api<ScanResolution>(`/products/scan/${encodeURIComponent(code)}`);
}
