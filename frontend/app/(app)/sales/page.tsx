'use client';
import React, { useState } from 'react';
import { Download, Eye, RotateCcw, Search } from 'lucide-react';
import { describeApiError } from '@/lib/api';
import { formatDateTime, formatMoney } from '@/lib/format';
import { useAuth } from '@/hooks/useAuth';
import { useInvoices } from '@/hooks/useInvoices';
import { useCreateReturn } from '@/hooks/useReturns';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ToastProvider';
import { usePasswordConfirm } from '@/components/PasswordConfirmProvider';
import { ReceiptActions } from '@/components/pos/ReceiptActions';
import type { Invoice } from '@/lib/types';

export default function SalesPage() {
  const { shop } = useAuth();
  const { toast } = useToast();
  const { confirmPassword } = usePasswordConfirm();
  const sym = shop?.currencySymbol || '₹';

  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search, 200);
  const invoicesQuery = useInvoices(debounced);
  const createReturn = useCreateReturn();

  const [selected, setSelected] = useState<Invoice | null>(null);
  const [returnTarget, setReturnTarget] = useState<Invoice | null>(null);
  const [returnQtys, setReturnQtys] = useState<Record<string, number>>({});
  const [refundMethod, setRefundMethod] = useState<'CASH' | 'CREDIT'>('CASH');
  const [reason, setReason] = useState('');

  const handleReturnSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnTarget) return;
    const items = Object.entries(returnQtys)
      .filter(([, q]) => q > 0)
      .map(([invoiceItemId, quantity]) => ({ invoiceItemId, quantity, restock: true }));
    if (items.length === 0) {
      toast('Select at least one item to return', 'error');
      return;
    }

    const password = await confirmPassword(
      'Authorize Return',
      `Confirm your account password to process return for ${returnTarget.invoiceNumber}.`
    );
    if (!password) return;

    try {
      await createReturn.mutateAsync({
        invoiceId: returnTarget.id,
        items,
        refundMethod,
        reason,
        password,
      });
      toast('Return processed successfully', 'success');
      setReturnTarget(null);
      setReturnQtys({});
      setReason('');
    } catch (err) {
      toast(describeApiError(err), 'error');
    }
  };

  const invoices = invoicesQuery.data?.invoices || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Sales & Invoices</h1>
          <p className="text-sm text-foreground-muted">
            Invoice history, receipts, CSV exports, and password-confirmed returns
          </p>
        </div>
        <a href="/api/invoices/export.csv">
          <Button variant="secondary">
            <Download className="h-4 w-4" />
            Export CSV
          </Button>
        </a>
      </div>

      <Card className="space-y-4">
        <div className="relative max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-foreground-muted" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by invoice #, customer name, or phone..."
            className="w-full rounded-xl border border-border bg-surface-muted pl-10 pr-4 py-2 text-sm focus:border-brand focus:outline-none"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-foreground-muted">
                <th className="py-2.5 pr-4">Invoice #</th>
                <th className="py-2.5 pr-4">Date</th>
                <th className="py-2.5 pr-4">Customer</th>
                <th className="py-2.5 pr-4">Method</th>
                <th className="py-2.5 pr-4">Status</th>
                <th className="py-2.5 pr-4 text-right">Total</th>
                <th className="py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {invoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-surface-muted/50">
                  <td className="py-3 pr-4 font-mono text-xs font-semibold">{inv.invoiceNumber}</td>
                  <td className="py-3 pr-4 text-xs text-foreground-muted">{formatDateTime(inv.createdAt)}</td>
                  <td className="py-3 pr-4">{inv.customer?.name || 'Walk-in'}</td>
                  <td className="py-3 pr-4 text-xs">{inv.paymentMethod}</td>
                  <td className="py-3 pr-4">
                    <Badge tone={inv.status === 'PAID' ? 'success' : 'warning'}>{inv.status}</Badge>
                  </td>
                  <td className="py-3 pr-4 text-right font-bold tabular">{formatMoney(inv.total, sym)}</td>
                  <td className="py-3 text-right">
                    <div className="inline-flex gap-1">
                      <Button size="sm" variant="ghost" onClick={() => setSelected(inv)}>
                        <Eye className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setReturnTarget(inv);
                          setReturnQtys({});
                        }}
                        title="Process Return"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
              {invoices.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-foreground-muted">
                    No invoices recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={`Invoice ${selected?.invoiceNumber || ''}`}
      >
        {selected && (
          <div className="space-y-4">
            <div className="divide-y divide-border-subtle text-sm">
              {selected.items.map((it) => (
                <div key={it.id} className="py-2 flex justify-between">
                  <span>
                    {it.name} <span className="text-xs text-foreground-muted">× {it.quantity}</span>
                  </span>
                  <span className="tabular font-semibold">{formatMoney(it.lineTotal, sym)}</span>
                </div>
              ))}
            </div>
            <div className="rounded-xl bg-surface-muted p-3 text-sm space-y-1">
              <div className="flex justify-between font-bold">
                <span>Total</span>
                <span className="tabular">{formatMoney(selected.total, sym)}</span>
              </div>
              <div className="flex justify-between text-xs text-foreground-muted">
                <span>Paid ({selected.paymentMethod})</span>
                <span className="tabular">{formatMoney(selected.paidAmount, sym)}</span>
              </div>
            </div>
            <ReceiptActions invoice={selected} shop={shop} />
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(returnTarget)}
        onClose={() => setReturnTarget(null)}
        title={`Return Items — ${returnTarget?.invoiceNumber || ''}`}
      >
        {returnTarget && (
          <form onSubmit={handleReturnSubmit} className="space-y-4">
            <div className="space-y-2">
              {returnTarget.items.map((it) => (
                <div key={it.id} className="flex items-center justify-between rounded-lg bg-surface-muted p-2.5 text-sm">
                  <div>
                    <p className="font-medium">{it.name}</p>
                    <p className="text-xs text-foreground-muted">Sold Qty: {it.quantity}</p>
                  </div>
                  <input
                    type="number"
                    min={0}
                    max={it.quantity}
                    value={returnQtys[it.id] || 0}
                    onChange={(e) =>
                      setReturnQtys((prev) => ({
                        ...prev,
                        [it.id]: Math.min(it.quantity, Math.max(0, Number(e.target.value) || 0)),
                      }))
                    }
                    className="w-20 rounded-lg border border-border bg-surface px-2 py-1 text-right text-sm tabular"
                  />
                </div>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <select
                value={refundMethod}
                onChange={(e) => setRefundMethod(e.target.value as 'CASH' | 'CREDIT')}
                className="rounded-lg border border-border bg-surface px-3 py-2 text-sm"
              >
                <option value="CASH">Cash Refund</option>
                <option value="CREDIT">Issue Store Credit</option>
              </select>
              <input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Reason (optional)"
                className="rounded-lg border border-border bg-surface px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setReturnTarget(null)}>Cancel</Button>
              <Button type="submit" variant="danger">Confirm Return</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
