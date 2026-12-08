'use client';
import React, { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { api, describeApiError } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ToastProvider';
import type { Invoice } from '@/lib/types';

export interface NetReturnItem {
  invoiceItemId: string;
  name: string;
  quantity: number;
  refundAmount: number;
}

export function ReturnPanel({
  open,
  onClose,
  onAttachReturns,
  symbol = '₹',
}: {
  open: boolean;
  onClose: () => void;
  onAttachReturns: (items: NetReturnItem[]) => void;
  symbol?: string;
}) {
  const { toast } = useToast();
  const [query, setQuery] = useState('');
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [selectedQty, setSelectedQty] = useState<Record<string, number>>({});

  const lookup = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api<{ invoices: Invoice[] }>(`/invoices?q=${encodeURIComponent(query.trim())}`);
      if (res.invoices.length === 0) {
        toast('No matching invoice found', 'error');
        return;
      }
      const detail = await api<{ invoice: Invoice }>(`/invoices/${res.invoices[0].id}`);
      setInvoice(detail.invoice);
      setSelectedQty({});
    } catch (err) {
      toast(describeApiError(err), 'error');
    }
  };

  const apply = () => {
    if (!invoice) return;
    const out: NetReturnItem[] = [];
    for (const item of invoice.items) {
      const qty = Number(selectedQty[item.id] || 0);
      if (qty <= 0) continue;
      const perUnit = item.quantity > 0 ? item.lineTotal / item.quantity : 0;
      out.push({
        invoiceItemId: item.id,
        name: item.name,
        quantity: qty,
        refundAmount: Math.round(perUnit * qty * 100) / 100,
      });
    }
    onAttachReturns(out);
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title="Net Previous Return Against Bill" maxWidth="max-w-xl">
      <div className="space-y-4">
        <form onSubmit={lookup} className="flex gap-2">
          <div className="flex-1">
            <Input
              placeholder="Search Invoice # or customer phone..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <Button type="submit" variant="secondary">
            Find Bill
          </Button>
        </form>

        {invoice && (
          <div className="space-y-3 border-t border-border-subtle pt-3">
            <p className="text-xs font-semibold text-foreground-muted">
              Invoice {invoice.invoiceNumber} — Total {formatMoney(invoice.total, symbol)}
            </p>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {invoice.items.map((it) => {
                const returned = (it.returnItems || []).reduce((s, r) => s + r.quantity, 0);
                const remaining = Math.max(0, it.quantity - returned);
                return (
                  <div key={it.id} className="flex items-center justify-between rounded-lg bg-surface-muted p-2.5 text-sm">
                    <div>
                      <p className="font-medium">{it.name}</p>
                      <p className="text-xs text-foreground-muted">
                        Returnable: {remaining} of {it.quantity}
                      </p>
                    </div>
                    <input
                      type="number"
                      min={0}
                      max={remaining}
                      step="1"
                      value={selectedQty[it.id] || 0}
                      onChange={(e) =>
                        setSelectedQty((prev) => ({
                          ...prev,
                          [it.id]: Math.min(remaining, Math.max(0, Number(e.target.value) || 0)),
                        }))
                      }
                      className="w-20 rounded-lg border border-border bg-surface px-2 py-1 text-right text-sm tabular"
                    />
                  </div>
                );
              })}
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={onClose}>
                Cancel
              </Button>
              <Button onClick={apply}>
                <RotateCcw className="h-4 w-4" />
                Attach Return Credit
              </Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
