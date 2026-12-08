'use client';
import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FileDown, PackageCheck, Plus, Truck } from 'lucide-react';
import { api, describeApiError } from '@/lib/api';
import { formatDate, formatMoney } from '@/lib/format';
import { PO_STATUS_LABELS } from '@/lib/enumLabels';
import { queryKeys } from '@/lib/queryKeys';
import { useAuth } from '@/hooks/useAuth';
import { useProducts } from '@/hooks/useProducts';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ToastProvider';
import type { Product } from '@/lib/types';

interface SupplierRow {
  id: string;
  name: string;
  contactName: string;
  phone: string;
  email: string;
  gstin: string;
}

interface PurchaseOrderRow {
  id: string;
  poNumber: string;
  status: string;
  total: number;
  createdAt: string;
  supplier: SupplierRow;
  items: Array<{ id: string; quantity: number; unitCost: number; product: Product }>;
}

export default function PurchasingPage() {
  const { shop } = useAuth();
  const qc = useQueryClient();
  const { toast } = useToast();
  const sym = shop?.currencySymbol || '₹';

  const suppliersQuery = useQuery({
    queryKey: queryKeys.suppliers,
    queryFn: () => api<{ suppliers: SupplierRow[] }>('/purchasing/suppliers'),
  });
  const reorderQuery = useQuery({
    queryKey: queryKeys.reorder,
    queryFn: () => api<{ suggestions: Array<Product & { suggestedQty: number }> }>('/purchasing/reorder'),
  });
  const posQuery = useQuery({
    queryKey: queryKeys.purchaseOrders,
    queryFn: () => api<{ orders: PurchaseOrderRow[] }>('/purchasing/orders'),
  });
  const productsQuery = useProducts('');

  const [supOpen, setSupOpen] = useState(false);
  const [supForm, setSupForm] = useState({ name: '', contactName: '', phone: '', email: '', gstin: '' });

  const [poOpen, setPoOpen] = useState(false);
  const [poSupplierId, setPoSupplierId] = useState('');
  const [poProductId, setPoProductId] = useState('');
  const [poQty, setPoQty] = useState(10);
  const [poCost, setPoCost] = useState(0);

  const suppliers = suppliersQuery.data?.suppliers || [];
  const suggestions = reorderQuery.data?.suggestions || [];
  const orders = posQuery.data?.orders || [];
  const products = productsQuery.data?.products || [];

  const receivePo = async (id: string) => {
    try {
      await api(`/purchasing/orders/${id}/receive`, { method: 'POST' });
      qc.invalidateQueries({ queryKey: ['purchasing'] });
      qc.invalidateQueries({ queryKey: ['products'] });
      toast('Purchase order received into stock', 'success');
    } catch (err) {
      toast(describeApiError(err), 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Purchasing</h1>
          <p className="text-sm text-foreground-muted">
            Suppliers, low-stock reorder suggestions, and Purchase Orders
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => setSupOpen(true)}>
            <Plus className="h-4 w-4" />
            Add Supplier
          </Button>
          <Button onClick={() => setPoOpen(true)}>
            <Truck className="h-4 w-4" />
            New Purchase Order
          </Button>
        </div>
      </div>

      {suggestions.length > 0 && (
        <Card className="space-y-3">
          <h2 className="text-sm font-semibold">Reorder Suggestions ({suggestions.length})</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {suggestions.slice(0, 6).map((s) => (
              <div key={s.id} className="rounded-xl border border-border p-3 flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold">{s.name}</p>
                  <p className="text-xs text-foreground-muted">
                    Stock: {s.stock} (min {s.reorderPoint})
                  </p>
                </div>
                <Badge tone="warning">Order +{s.suggestedQty}</Badge>
              </div>
            ))}
          </div>
        </Card>
      )}

      <div className="grid lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 space-y-4">
          <h2 className="text-sm font-semibold">Purchase Orders</h2>
          <div className="divide-y divide-border-subtle">
            {orders.map((po) => (
              <div key={po.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-bold">{po.poNumber}</span>
                    <Badge tone={po.status === 'RECEIVED' ? 'success' : 'brand'}>
                      {PO_STATUS_LABELS[po.status] || po.status}
                    </Badge>
                  </div>
                  <p className="text-xs text-foreground-muted">
                    {po.supplier.name} • {formatDate(po.createdAt)} • {po.items.length} item(s)
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm tabular">{formatMoney(po.total, sym)}</span>
                  <a href={`/api/purchasing/orders/${po.id}/pdf`} target="_blank" rel="noreferrer">
                    <Button size="sm" variant="secondary">
                      <FileDown className="h-3.5 w-3.5" />
                      PDF
                    </Button>
                  </a>
                  {po.status !== 'RECEIVED' && po.status !== 'CANCELLED' && (
                    <Button size="sm" onClick={() => receivePo(po.id)}>
                      <PackageCheck className="h-3.5 w-3.5" />
                      Receive
                    </Button>
                  )}
                </div>
              </div>
            ))}
            {orders.length === 0 && (
              <p className="py-8 text-center text-sm text-foreground-muted">No purchase orders yet.</p>
            )}
          </div>
        </Card>

        <Card className="space-y-4">
          <h2 className="text-sm font-semibold">Suppliers ({suppliers.length})</h2>
          <div className="space-y-2.5">
            {suppliers.map((s) => (
              <div key={s.id} className="rounded-xl bg-surface-muted p-3 text-xs space-y-0.5">
                <p className="font-semibold text-sm">{s.name}</p>
                <p className="text-foreground-muted">{s.contactName} • {s.phone}</p>
                {s.gstin && <p className="font-mono text-foreground-muted">GSTIN: {s.gstin}</p>}
              </div>
            ))}
            {suppliers.length === 0 && (
              <p className="text-xs text-foreground-muted">Add a supplier to start creating POs.</p>
            )}
          </div>
        </Card>
      </div>

      <Modal open={supOpen} onClose={() => setSupOpen(false)} title="Add Supplier">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await api('/purchasing/suppliers', { method: 'POST', body: supForm });
              qc.invalidateQueries({ queryKey: queryKeys.suppliers });
              toast('Supplier added', 'success');
              setSupOpen(false);
              setSupForm({ name: '', contactName: '', phone: '', email: '', gstin: '' });
            } catch (err) {
              toast(describeApiError(err), 'error');
            }
          }}
          className="space-y-3"
        >
          <Input label="Supplier Name" required value={supForm.name} onChange={(e) => setSupForm({ ...supForm, name: e.target.value })} />
          <Input label="Contact Person" value={supForm.contactName} onChange={(e) => setSupForm({ ...supForm, contactName: e.target.value })} />
          <Input label="Phone" value={supForm.phone} onChange={(e) => setSupForm({ ...supForm, phone: e.target.value })} />
          <Input label="Email" type="email" value={supForm.email} onChange={(e) => setSupForm({ ...supForm, email: e.target.value })} />
          <Input label="GSTIN" value={supForm.gstin} onChange={(e) => setSupForm({ ...supForm, gstin: e.target.value })} />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setSupOpen(false)}>Cancel</Button>
            <Button type="submit">Save Supplier</Button>
          </div>
        </form>
      </Modal>

      <Modal open={poOpen} onClose={() => setPoOpen(false)} title="Create Purchase Order">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const prod = products.find((p) => p.id === poProductId);
              await api('/purchasing/orders', {
                method: 'POST',
                body: {
                  supplierId: poSupplierId,
                  items: [
                    {
                      productId: poProductId,
                      quantity: poQty,
                      unitCost: poCost || prod?.purchasePrice || 0,
                      taxRate: prod?.taxRate || 0,
                    },
                  ],
                },
              });
              qc.invalidateQueries({ queryKey: queryKeys.purchaseOrders });
              toast('Purchase order created', 'success');
              setPoOpen(false);
            } catch (err) {
              toast(describeApiError(err), 'error');
            }
          }}
          className="space-y-3"
        >
          <div className="space-y-1">
            <label className="block text-xs font-medium text-foreground-muted">Supplier</label>
            <select
              required
              value={poSupplierId}
              onChange={(e) => setPoSupplierId(e.target.value)}
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
            >
              <option value="">Select supplier...</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-foreground-muted">Product</label>
            <select
              required
              value={poProductId}
              onChange={(e) => {
                const id = e.target.value;
                setPoProductId(id);
                const p = products.find((x) => x.id === id);
                if (p) setPoCost(p.purchasePrice);
              }}
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
            >
              <option value="">Select product...</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>{p.name} ({p.barcode})</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Quantity" type="number" min={1} value={poQty} onChange={(e) => setPoQty(Number(e.target.value) || 1)} />
            <Input label="Unit Cost" type="number" step="0.01" value={poCost} onChange={(e) => setPoCost(Number(e.target.value) || 0)} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setPoOpen(false)}>Cancel</Button>
            <Button type="submit">Create PO</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
