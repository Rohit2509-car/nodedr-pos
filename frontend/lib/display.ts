import { api } from './api';

export interface DisplayPayload {
  items: Array<{ name: string; quantity: number; unitPrice: number; lineTotal: number }>;
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  customerName?: string;
  upiQrDataUrl?: string;
  status: 'IDLE' | 'ACTIVE' | 'PAID';
}

export async function pushDisplayState(payload: DisplayPayload) {
  return api('/display/state', { method: 'POST', body: payload }).catch(() => null);
}
