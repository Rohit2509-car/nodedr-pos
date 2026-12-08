'use client';
import React, { useState } from 'react';
import { api } from '@/lib/api';
import { usePoller } from '@/hooks/usePoller';
import { formatMoney } from '@/lib/format';
import { Card } from '@/components/ui/Card';

interface DisplayState {
  items: Array<{ name: string; quantity: number; unitPrice: number; lineTotal: number }>;
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  currencySymbol: string;
  shopName: string;
  customerName: string;
  upiQrDataUrl: string;
  status: string;
}

export default function CustomerDisplayPage() {
  const [state, setState] = useState<DisplayState | null>(null);

  usePoller(async () => {
    const res = await api<{ state: DisplayState }>('/display/state').catch(() => null);
    if (res?.state) setState(res.state);
  }, 1500);

  const sym = state?.currencySymbol || '₹';

  return (
    <div className="min-h-screen bg-background text-foreground p-6 sm:p-10 flex flex-col justify-between">
      <div className="max-w-4xl mx-auto w-full space-y-6">
        <div className="flex items-center justify-between border-b border-border pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-soft">
              <img src="/logo.png" alt="Logo" className="h-8 w-8 object-contain" />
            </div>
            <div>
              <h1 className="text-xl font-bold">{state?.shopName || 'NodeDR POS'}</h1>
              <p className="text-xs text-foreground-muted">Customer Counter Display</p>
            </div>
          </div>
          {state?.customerName && (
            <div className="rounded-full bg-brand-soft px-4 py-1.5 text-sm font-semibold text-brand">
              Welcome, {state.customerName}
            </div>
          )}
        </div>

        <div className="grid lg:grid-cols-3 gap-6">
          <Card className="lg:col-span-2 space-y-3">
            <h2 className="text-sm font-semibold text-foreground-muted uppercase tracking-wider">
              Current Items
            </h2>
            {!state || state.items.length === 0 ? (
              <div className="py-16 text-center text-foreground-muted">
                Ready for next customer...
              </div>
            ) : (
              <div className="divide-y divide-border-subtle">
                {state.items.map((it, idx) => (
                  <div key={`${it.name}-${idx}`} className="py-3 flex items-center justify-between">
                    <div>
                      <p className="font-semibold text-base">{it.name}</p>
                      <p className="text-xs text-foreground-muted tabular">
                        {it.quantity} × {formatMoney(it.unitPrice, sym)}
                      </p>
                    </div>
                    <p className="text-base font-bold tabular">{formatMoney(it.lineTotal, sym)}</p>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="tile-dark flex flex-col justify-between space-y-6">
            <div className="space-y-2">
              <p className="text-xs uppercase tracking-wider opacity-75">Amount Payable</p>
              <p className="num-xl text-white">{formatMoney(state?.total || 0, sym)}</p>
              <div className="pt-2 text-xs opacity-80 space-y-1">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span className="tabular">{formatMoney(state?.subtotal || 0, sym)}</span>
                </div>
                {(state?.discount || 0) > 0 && (
                  <div className="flex justify-between">
                    <span>Discount</span>
                    <span className="tabular">-{formatMoney(state?.discount || 0, sym)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Tax</span>
                  <span className="tabular">{formatMoney(state?.tax || 0, sym)}</span>
                </div>
              </div>
            </div>

            {state?.upiQrDataUrl && (
              <div className="rounded-xl bg-white p-3 text-center">
                <img src={state.upiQrDataUrl} alt="Scan to Pay UPI" className="w-44 h-44 mx-auto" />
                <p className="mt-1 text-xs font-semibold text-[#17251d]">Scan to Pay via UPI</p>
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
