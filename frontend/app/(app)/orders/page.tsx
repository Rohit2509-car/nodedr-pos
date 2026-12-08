'use client';
import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ClipboardList, Plus, Search, Sparkles, Trash2 } from 'lucide-react';
import { api, describeApiError } from '@/lib/api';
import { formatDateTime, formatMoney } from '@/lib/format';
import { ORDER_STATUS_LABELS } from '@/lib/enumLabels';
import { queryKeys } from '@/lib/queryKeys';
import { useAuth } from '@/hooks/useAuth';
import { useProducts } from '@/hooks/useProducts';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ToastProvider';

interface OrderRow {
  id: string;
  orderNumber: string;
  pickupCode: string;
  source: string;
  status: string;
  customerName: string;
  customerPhone: string;
  subtotal: number;
  taxAmount: number;
  total: number;
  paid: boolean;
  notes: string;
  createdAt: string;
  invoice?: { id: string; invoiceNumber: string } | null;
  items: Array<{ id: string; name: string; quantity: number; unitPrice: number; lineTotal: number }>;
}

const COLUMNS = ['NEW', 'PACKING', 'READY', 'COLLECTED'] as const;

function statusTone(status: string): 'brand' | 'success' | 'warning' | 'danger' | 'neutral' {
  if (status === 'COLLECTED') return 'success';
  if (status === 'READY') return 'brand';
  if (status === 'PACKING') return 'warning';
  if (status === 'CANCELLED') return 'danger';
  return 'neutral';
}

export default function OrdersPage() {
  const { shop } = useAuth();
  const qc = useQueryClient();
  const { toast } = useToast();
  const sym = shop?.currencySymbol || '₹';

  const [codeQuery, setCodeQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [foundOrder, setFoundOrder] = useState<OrderRow | null>(null);
  const [collectMethod, setCollectMethod] = useState<'CASH' | 'UPI' | 'CARD'>('CASH');

  const [createOpen, setCreateOpen] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [source, setSource] = useState('ONLINE');
  const [notes, setNotes] = useState('');
  const [draftItems, setDraftItems] = useState<Array<{ productId: string; quantity: number }>>([]);
  const [selectedProductId, setSelectedProductId] = useState('');
  const [fillingStages, setFillingStages] = useState(false);

  const ordersQuery = useQuery({
    queryKey: queryKeys.orders(),
    queryFn: () => api<{ orders: OrderRow[] }>('/orders'),
  });
  const productsQuery = useProducts('');
  const products = productsQuery.data?.products || [];

  const draftEstimatedTotal = useMemo(() => {
    return draftItems.reduce((sum, it) => {
      const prod = products.find((p) => p.id === it.productId);
      return sum + (prod?.sellingPrice || 0) * it.quantity;
    }, 0);
  }, [draftItems, products]);

  const updateStatus = async (id: string, status: string) => {
    try {
      await api(`/orders/${id}/status`, { method: 'PATCH', body: { status } });
      qc.invalidateQueries({ queryKey: ['orders'] });
      toast(`Order moved to ${status}`, 'success');
    } catch (err) {
      toast(describeApiError(err), 'error');
    }
  };

  const collectOrder = async (id: string, paymentMethod: 'CASH' | 'UPI' | 'CARD' = 'CASH') => {
    try {
      const res = await api<{ order: OrderRow; invoice?: { invoiceNumber: string } | null }>(
        `/orders/${id}/collect`,
        { method: 'POST', body: { paymentMethod } }
      );
      qc.invalidateQueries({ queryKey: ['orders'] });
      qc.invalidateQueries({ queryKey: ['invoices'] });
      qc.invalidateQueries({ queryKey: ['products'] });
      qc.invalidateQueries({ queryKey: ['customers'] });
      toast(
        res.invoice?.invoiceNumber
          ? `Collected & billed (${res.invoice.invoiceNumber})`
          : 'Order collected',
        'success'
      );
    } catch (err) {
      toast(describeApiError(err), 'error');
    }
  };

  const lookupPickup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!codeQuery.trim()) return;
    try {
      const res = await api<{ order: OrderRow }>(
        `/orders/by-code/${encodeURIComponent(codeQuery.trim())}`
      );
      setCollectMethod('CASH');
      setFoundOrder(res.order);
    } catch (err) {
      toast(describeApiError(err), 'error');
    }
  };

  const openCreateModal = () => {
    setCustomerName('');
    setCustomerPhone('');
    setSource('ONLINE');
    setNotes('');
    const first = products[0];
    setSelectedProductId(first?.id || '');
    setDraftItems(first ? [{ productId: first.id, quantity: 1 }] : []);
    setCreateOpen(true);
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (draftItems.length === 0) {
      toast('Add at least one product to the order', 'error');
      return;
    }
    try {
      const res = await api<{ order: OrderRow }>('/orders', {
        method: 'POST',
        body: {
          customerName: customerName.trim() || 'Pickup Customer',
          customerPhone: customerPhone.trim(),
          source,
          notes,
          items: draftItems,
        },
      });
      qc.invalidateQueries({ queryKey: ['orders'] });
      qc.invalidateQueries({ queryKey: ['customers'] });
      setCreateOpen(false);
      toast(`Created ${res.order.orderNumber} (Pickup: ${res.order.pickupCode})`, 'success');
    } catch (err) {
      toast(describeApiError(err), 'error');
    }
  };

  const orders = ordersQuery.data?.orders || [];
  const hasEmptyActiveColumn = ['NEW', 'PACKING', 'READY'].some(
    (col) => orders.filter((o) => o.status === col).length === 0
  );

  const fillEmptyStages = async () => {
    if (products.length === 0) {
      toast('Add at least one product in Inventory or POS first', 'info');
      return;
    }
    setFillingStages(true);
    try {
      const samples = [
        { status: 'NEW', name: 'Ananya Verma', phone: '9820112233', source: 'ONLINE' },
        { status: 'PACKING', name: 'Vikram Patel', phone: '9820445566', source: 'PHONE' },
        { status: 'READY', name: 'Meera Nair', phone: '9820778899', source: 'WOOCOMMERCE' },
      ];
      let added = 0;
      for (let i = 0; i < samples.length; i++) {
        const s = samples[i];
        if (orders.some((o) => o.status === s.status)) continue;
        const prod = products[i % products.length];
        await api('/orders', {
          method: 'POST',
          body: {
            customerName: s.name,
            customerPhone: s.phone,
            source: s.source,
            status: s.status,
            items: [{ productId: prod.id, quantity: 1 }],
          },
        });
        added++;
      }
      await ordersQuery.refetch();
      qc.invalidateQueries({ queryKey: ['customers'] });
      toast(added > 0 ? `Added ${added} sample order(s) to empty columns` : 'All columns already have orders', 'success');
    } catch (err) {
      toast(describeApiError(err), 'error');
    } finally {
      setFillingStages(false);
    }
  };

  const filteredTableOrders =
    statusFilter === 'ALL' ? orders : orders.filter((o) => o.status === statusFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Orders</h1>
          <p className="text-sm text-foreground-muted">
            Omnichannel pickup & fulfillment workflow (WooCommerce, Shopify, API, MCP)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <form onSubmit={lookupPickup} className="flex gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-foreground-muted" />
              <input
                value={codeQuery}
                onChange={(e) => setCodeQuery(e.target.value)}
                placeholder="Lookup pickup code..."
                className="rounded-lg border border-border bg-surface pl-8 pr-3 py-1.5 text-sm"
              />
            </div>
            <Button type="submit" size="sm" variant="secondary">Find</Button>
          </form>
          {hasEmptyActiveColumn && products.length > 0 && (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={fillingStages}
              onClick={fillEmptyStages}
            >
              <Sparkles className="h-3.5 w-3.5" />
              {fillingStages ? 'Filling...' : 'Fill Empty Columns'}
            </Button>
          )}
          <Button type="button" size="sm" onClick={openCreateModal}>
            <Plus className="h-3.5 w-3.5" />
            New Order
          </Button>
        </div>
      </div>

      {/* 4-Column Kanban Fulfillment Board */}
      <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
        {COLUMNS.map((col) => {
          const list = orders.filter((o) => o.status === col);
          return (
            <Card key={col} className="space-y-3 bg-surface-muted/40">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wider text-foreground-muted flex items-center gap-1.5">
                  <ClipboardList className="h-3.5 w-3.5 text-brand" />
                  {ORDER_STATUS_LABELS[col] || col}
                </h2>
                <Badge tone="neutral">{list.length}</Badge>
              </div>

              <div className="space-y-3">
                {list.map((order) => (
                  <div key={order.id} className="rounded-xl border border-border bg-surface p-3.5 space-y-2.5 shadow-sm">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-mono text-xs font-bold">{order.orderNumber}</p>
                        <p className="text-xs text-foreground-muted">
                          Pickup: <strong className="text-brand">{order.pickupCode}</strong> • {order.source}
                        </p>
                      </div>
                      <span className="font-bold text-sm tabular">{formatMoney(order.total, sym)}</span>
                    </div>

                    <div className="text-xs">
                      <p className="font-medium">{order.customerName}</p>
                      {order.customerPhone && <p className="text-foreground-muted">{order.customerPhone}</p>}
                      <p className="text-[11px] text-foreground-muted mt-1">
                        {order.items.map((it) => `${it.name} × ${it.quantity}`).join(', ')}
                      </p>
                      {order.invoice?.invoiceNumber && (
                        <p className="text-[11px] font-mono text-success mt-0.5">
                          Invoice: {order.invoice.invoiceNumber}
                        </p>
                      )}
                      <p className="text-[11px] text-foreground-muted mt-0.5">{formatDateTime(order.createdAt)}</p>
                    </div>

                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {col === 'NEW' && (
                        <Button size="sm" variant="secondary" onClick={() => updateStatus(order.id, 'PACKING')}>
                          Start Packing
                        </Button>
                      )}
                      {col === 'PACKING' && (
                        <Button size="sm" variant="secondary" onClick={() => updateStatus(order.id, 'READY')}>
                          Mark Ready
                        </Button>
                      )}
                      {col === 'READY' && (
                        <Button size="sm" onClick={() => collectOrder(order.id)}>
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Collect & Bill
                        </Button>
                      )}
                      {col !== 'COLLECTED' && (
                        <Button size="sm" variant="ghost" onClick={() => updateStatus(order.id, 'CANCELLED')}>
                          Cancel
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
                {list.length === 0 && (
                  <p className="py-6 text-center text-xs text-foreground-muted">No orders</p>
                )}
              </div>
            </Card>
          );
        })}
      </div>

      {/* All Orders Table */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold">All Orders Table ({filteredTableOrders.length})</h2>
            <p className="text-xs text-foreground-muted">Complete order ledger across all statuses</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(['ALL', 'NEW', 'PACKING', 'READY', 'COLLECTED', 'CANCELLED'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                  statusFilter === st
                    ? 'bg-brand text-brand-foreground'
                    : 'bg-surface-muted text-foreground-muted hover:text-foreground'
                }`}
              >
                {st === 'ALL' ? 'All' : ORDER_STATUS_LABELS[st] || st}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-foreground-muted">
                <th className="py-2.5 pr-4">Order #</th>
                <th className="py-2.5 pr-4">Pickup</th>
                <th className="py-2.5 pr-4">Source</th>
                <th className="py-2.5 pr-4">Customer</th>
                <th className="py-2.5 pr-4">Items</th>
                <th className="py-2.5 pr-4">Status</th>
                <th className="py-2.5 pr-4">Payment</th>
                <th className="py-2.5 pr-4 text-right">Total</th>
                <th className="py-2.5 pr-4">Created</th>
                <th className="py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {filteredTableOrders.map((o) => (
                <tr key={o.id} className="hover:bg-surface-muted/50">
                  <td className="py-3 pr-4 font-mono text-xs font-semibold">
                    <div>{o.orderNumber}</div>
                    {o.invoice?.invoiceNumber && (
                      <div className="text-[11px] text-success">{o.invoice.invoiceNumber}</div>
                    )}
                  </td>
                  <td className="py-3 pr-4 font-mono text-xs font-bold text-brand">{o.pickupCode}</td>
                  <td className="py-3 pr-4 text-xs">{o.source}</td>
                  <td className="py-3 pr-4">
                    <div className="font-medium">{o.customerName}</div>
                    {o.customerPhone && (
                      <div className="text-xs text-foreground-muted font-mono">{o.customerPhone}</div>
                    )}
                  </td>
                  <td className="py-3 pr-4 text-xs text-foreground-muted max-w-[200px] truncate">
                    {o.items.map((it) => `${it.name} × ${it.quantity}`).join(', ')}
                  </td>
                  <td className="py-3 pr-4">
                    <Badge tone={statusTone(o.status)}>{ORDER_STATUS_LABELS[o.status] || o.status}</Badge>
                  </td>
                  <td className="py-3 pr-4">
                    <Badge tone={o.paid ? 'success' : 'warning'}>{o.paid ? 'Paid' : 'Unpaid'}</Badge>
                  </td>
                  <td className="py-3 pr-4 text-right font-bold tabular">{formatMoney(o.total, sym)}</td>
                  <td className="py-3 pr-4 text-xs text-foreground-muted whitespace-nowrap">
                    {formatDateTime(o.createdAt)}
                  </td>
                  <td className="py-3 text-right whitespace-nowrap">
                    <div className="inline-flex gap-1">
                      {o.status === 'NEW' && (
                        <Button size="sm" variant="secondary" onClick={() => updateStatus(o.id, 'PACKING')}>
                          Pack
                        </Button>
                      )}
                      {o.status === 'PACKING' && (
                        <Button size="sm" variant="secondary" onClick={() => updateStatus(o.id, 'READY')}>
                          Ready
                        </Button>
                      )}
                      {o.status === 'READY' && (
                        <Button size="sm" onClick={() => collectOrder(o.id)}>
                          Collect
                        </Button>
                      )}
                      {o.status !== 'COLLECTED' && o.status !== 'CANCELLED' && (
                        <Button size="sm" variant="ghost" onClick={() => updateStatus(o.id, 'CANCELLED')}>
                          Cancel
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {filteredTableOrders.length === 0 && (
                <tr>
                  <td colSpan={10} className="py-8 text-center text-sm text-foreground-muted">
                    No orders match this filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Pickup / Online Order" maxWidth="max-w-xl">
        <form onSubmit={handleCreateOrder} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <Input
              label="Customer Name"
              required
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="e.g. Rohit Sharma"
            />
            <Input
              label="Customer Phone"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="9876543210"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-foreground-muted">Order Source</label>
              <select
                value={source}
                onChange={(e) => setSource(e.target.value)}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
              >
                <option value="ONLINE">Online Pickup</option>
                <option value="PHONE">Phone / WhatsApp</option>
                <option value="WOOCOMMERCE">WooCommerce</option>
                <option value="SHOPIFY">Shopify</option>
              </select>
            </div>
            <Input
              label="Notes (Optional)"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Pickup time or instructions"
            />
          </div>

          <div className="space-y-2 border-t border-border-subtle pt-3">
            <label className="block text-xs font-medium text-foreground-muted">Add Items from Catalog</label>
            <div className="flex gap-2">
              <select
                value={selectedProductId}
                onChange={(e) => setSelectedProductId(e.target.value)}
                className="flex-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm"
              >
                {products.length === 0 && <option value="">No products in catalog</option>}
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({formatMoney(p.sellingPrice, sym)} • Stock: {p.stock})
                  </option>
                ))}
              </select>
              <Button
                type="button"
                variant="secondary"
                disabled={!selectedProductId}
                onClick={() => {
                  if (!selectedProductId) return;
                  setDraftItems((prev) => {
                    const existing = prev.find((i) => i.productId === selectedProductId);
                    if (existing) {
                      return prev.map((i) =>
                        i.productId === selectedProductId ? { ...i, quantity: i.quantity + 1 } : i
                      );
                    }
                    return [...prev, { productId: selectedProductId, quantity: 1 }];
                  });
                }}
              >
                <Plus className="h-4 w-4" />
                Add Item
              </Button>
            </div>

            <div className="space-y-1.5 max-h-40 overflow-y-auto">
              {draftItems.map((it) => {
                const prod = products.find((p) => p.id === it.productId);
                return (
                  <div key={it.productId} className="flex items-center justify-between rounded-lg bg-surface-muted px-3 py-2 text-xs">
                    <span className="font-medium">{prod?.name || it.productId}</span>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={1}
                        value={it.quantity}
                        onChange={(e) =>
                          setDraftItems((prev) =>
                            prev.map((x) =>
                              x.productId === it.productId
                                ? { ...x, quantity: Math.max(1, Number(e.target.value) || 1) }
                                : x
                            )
                          )
                        }
                        className="w-16 rounded border border-border bg-surface px-2 py-1 text-right tabular"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setDraftItems((prev) => prev.filter((x) => x.productId !== it.productId))
                        }
                        className="text-danger"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-between text-xs font-semibold pt-1">
              <span className="text-foreground-muted">Estimated Order Total</span>
              <span className="tabular text-brand">{formatMoney(draftEstimatedTotal, sym)}</span>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={draftItems.length === 0}>
              Create Order
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(foundOrder)}
        onClose={() => setFoundOrder(null)}
        title={`Order ${foundOrder?.orderNumber || ''} (${foundOrder?.pickupCode || ''})`}
      >
        {foundOrder && (
          <div className="space-y-4">
            <div className="flex items-center justify-between text-sm">
              <div>
                <p className="font-semibold">{foundOrder.customerName}</p>
                <p className="text-xs text-foreground-muted">{foundOrder.customerPhone}</p>
              </div>
              <Badge tone={statusTone(foundOrder.status)}>
                {ORDER_STATUS_LABELS[foundOrder.status] || foundOrder.status}
              </Badge>
            </div>
            <div className="divide-y divide-border-subtle text-sm">
              {foundOrder.items.map((it) => (
                <div key={it.id} className="py-1.5 flex justify-between">
                  <span>{it.name} × {it.quantity}</span>
                  <span className="tabular font-semibold">{formatMoney(it.lineTotal, sym)}</span>
                </div>
              ))}
            </div>
            {foundOrder.status !== 'COLLECTED' && foundOrder.status !== 'CANCELLED' && (
              <div className="flex items-center justify-between gap-3 rounded-xl bg-surface-muted p-3 text-xs">
                <span className="font-semibold">Payment Method</span>
                <select
                  value={collectMethod}
                  onChange={(e) => setCollectMethod(e.target.value as 'CASH' | 'UPI' | 'CARD')}
                  className="rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs"
                >
                  <option value="CASH">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="CARD">Card</option>
                </select>
              </div>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              {foundOrder.status !== 'COLLECTED' && foundOrder.status !== 'CANCELLED' && (
                <Button
                  onClick={async () => {
                    await collectOrder(foundOrder.id, collectMethod);
                    setFoundOrder(null);
                  }}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Collect & Bill ({formatMoney(foundOrder.total, sym)})
                </Button>
              )}
              <Button variant="secondary" onClick={() => setFoundOrder(null)}>Close</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
