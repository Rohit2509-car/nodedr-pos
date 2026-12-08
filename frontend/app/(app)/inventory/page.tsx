'use client';
import React, { useState } from 'react';
import { Plus, Search, Upload, Printer, QrCode, Edit, Trash2, ArrowUpDown } from 'lucide-react';
import { api, describeApiError } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { UQC_UNITS } from '@/lib/masters';
import { getBarcodeImageUrl } from '@/lib/barcode';
import { getProductImageSrc } from '@/lib/productImage';
import { useAuth } from '@/hooks/useAuth';
import { useProductMutations, useProducts } from '@/hooks/useProducts';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ToastProvider';
import { ProductLookupModal } from '@/components/inventory/ProductLookupModal';
import { BarcodeDownloadPanel } from '@/components/inventory/BarcodeDownloadPanel';
import { ProductImageField } from '@/components/inventory/ProductImageField';
import type { Product } from '@/lib/types';

export default function InventoryPage() {
  const { shop } = useAuth();
  const { toast } = useToast();
  const sym = shop?.currencySymbol || '₹';

  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search, 200);
  const productsQuery = useProducts(debounced);
  const { create, update, remove } = useProductMutations();

  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [adjustTarget, setAdjustTarget] = useState<Product | null>(null);
  const [adjustDelta, setAdjustDelta] = useState(0);
  const [importOpen, setImportOpen] = useState(false);
  const [labelTarget, setLabelTarget] = useState<Product | null>(null);
  const [lookupOpen, setLookupOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);

  const [form, setForm] = useState({
    name: '',
    barcode: '',
    sku: '',
    category: 'General',
    unit: 'PCS',
    purchasePrice: 0,
    sellingPrice: 0,
    taxRate: 0,
    stock: 0,
    reorderPoint: 5,
    hsnCode: '',
    trackSerial: false,
    warrantyMonths: 0,
    imageDataUrl: '',
  });

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: '',
      barcode: String(Date.now()).slice(-12),
      sku: '',
      category: 'General',
      unit: 'PCS',
      purchasePrice: 0,
      sellingPrice: 0,
      taxRate: 5,
      stock: 10,
      reorderPoint: 5,
      hsnCode: '',
      trackSerial: false,
      warrantyMonths: 0,
      imageDataUrl: '',
    });
    setProductModalOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setForm({
      name: p.name,
      barcode: p.barcode,
      sku: p.sku || '',
      category: p.category,
      unit: p.unit,
      purchasePrice: p.purchasePrice,
      sellingPrice: p.sellingPrice,
      taxRate: p.taxRate,
      stock: p.stock,
      reorderPoint: p.reorderPoint,
      hsnCode: p.hsnCode,
      trackSerial: p.trackSerial,
      warrantyMonths: p.warrantyMonths,
      imageDataUrl: '',
    });
    setProductModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editing) {
        await update.mutateAsync({ id: editing.id, ...form });
        toast('Product updated', 'success');
      } else {
        await create.mutateAsync(form);
        toast('Product added', 'success');
      }
      setProductModalOpen(false);
    } catch (err) {
      toast(describeApiError(err), 'error');
    }
  };

  const handleBulkImport = async (file: File) => {
    try {
      const buf = await file.arrayBuffer();
      const res = await api<{ imported: number; updated: number; errors: Array<{ row: number; error: string }> }>(
        '/products/import',
        { method: 'POST', rawBody: buf }
      );
      toast(`Imported ${res.imported}, updated ${res.updated}`, 'success');
      setImportOpen(false);
      productsQuery.refetch();
    } catch (err) {
      toast(describeApiError(err), 'error');
    }
  };

  const products = productsQuery.data?.products || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Inventory</h1>
          <p className="text-sm text-foreground-muted">
            Manage products, barcodes, stock thresholds, and shelf labels
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setLookupOpen(true)}>
            <Search className="h-4 w-4" />
            Code Lookup
          </Button>
          <Button variant="secondary" onClick={() => setSheetOpen(true)}>
            <QrCode className="h-4 w-4" />
            Label Sheet
          </Button>
          <Button variant="secondary" onClick={() => setImportOpen(true)}>
            <Upload className="h-4 w-4" />
            Bulk Import
          </Button>
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Add Product
          </Button>
        </div>
      </div>

      <Card className="space-y-4">
        <div className="relative max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-foreground-muted" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search products by name, barcode, SKU, category..."
            className="w-full rounded-xl border border-border bg-surface-muted pl-10 pr-4 py-2 text-sm focus:border-brand focus:outline-none"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-foreground-muted">
                <th className="py-2.5 pr-4">Product</th>
                <th className="py-2.5 pr-4">Barcode / SKU</th>
                <th className="py-2.5 pr-4">Price</th>
                <th className="py-2.5 pr-4">Tax</th>
                <th className="py-2.5 pr-4">Stock</th>
                <th className="py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {products.map((p) => (
                <tr key={p.id} className="hover:bg-surface-muted/50">
                  <td className="py-3 pr-4">
                    <div className="flex items-center gap-3">
                      {getProductImageSrc(p.imagePath) && (
                        <img
                          src={getProductImageSrc(p.imagePath) || ''}
                          alt={p.name}
                          className="h-9 w-9 rounded-lg object-cover border border-border"
                        />
                      )}
                      <div>
                        <p className="font-semibold">{p.name}</p>
                        <p className="text-xs text-foreground-muted">{p.category} • {p.unit}</p>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 pr-4 font-mono text-xs">
                    <div>{p.barcode}</div>
                    {p.sku && <div className="text-foreground-muted">SKU: {p.sku}</div>}
                  </td>
                  <td className="py-3 pr-4 tabular font-semibold">
                    {formatMoney(p.sellingPrice, sym)}
                  </td>
                  <td className="py-3 pr-4 tabular text-xs">{p.taxRate}%</td>
                  <td className="py-3 pr-4">
                    <Badge tone={p.stock <= p.reorderPoint ? 'warning' : 'success'}>
                      {p.stock} {p.unit}
                    </Badge>
                  </td>
                  <td className="py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setAdjustTarget(p);
                          setAdjustDelta(0);
                        }}
                        title="Adjust stock"
                      >
                        <ArrowUpDown className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setLabelTarget(p)}
                        title="Barcode label"
                      >
                        <QrCode className="h-3.5 w-3.5" />
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => openEdit(p)}>
                        <Edit className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={async () => {
                          await remove.mutateAsync(p.id);
                          toast('Product archived', 'info');
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-danger" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
              {products.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-foreground-muted">
                    No products found. Click Add Product or Bulk Import to get started.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* ProductModal */}
      <Modal
        open={productModalOpen}
        onClose={() => setProductModalOpen(false)}
        title={editing ? 'Edit Product' : 'Add Product'}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <Input label="Product Name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <Input label="Barcode" required value={form.barcode} onChange={(e) => setForm({ ...form, barcode: e.target.value })} />
            <Input label="SKU (Optional)" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} />
            <Input label="Category" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
            <div className="space-y-1">
              <label className="block text-xs font-medium text-foreground-muted">Unit (UQC)</label>
              <select
                value={form.unit}
                onChange={(e) => setForm({ ...form, unit: e.target.value })}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
              >
                {UQC_UNITS.map((u) => (
                  <option key={u.code} value={u.code}>{u.label}</option>
                ))}
              </select>
            </div>
            <Input label="HSN / SAC Code" value={form.hsnCode} onChange={(e) => setForm({ ...form, hsnCode: e.target.value })} />
            <Input label="Purchase Price" type="number" step="0.01" value={form.purchasePrice} onChange={(e) => setForm({ ...form, purchasePrice: Number(e.target.value) || 0 })} />
            <Input label="Selling Price" type="number" step="0.01" required value={form.sellingPrice} onChange={(e) => setForm({ ...form, sellingPrice: Number(e.target.value) || 0 })} />
            <Input label="Tax Rate (%)" type="number" step="0.1" value={form.taxRate} onChange={(e) => setForm({ ...form, taxRate: Number(e.target.value) || 0 })} />
            <Input label="Opening / Current Stock" type="number" step="0.01" value={form.stock} onChange={(e) => setForm({ ...form, stock: Number(e.target.value) || 0 })} />
            <Input label="Reorder Point" type="number" step="1" value={form.reorderPoint} onChange={(e) => setForm({ ...form, reorderPoint: Number(e.target.value) || 0 })} />
            <Input label="Warranty (Months)" type="number" step="1" value={form.warrantyMonths} onChange={(e) => setForm({ ...form, warrantyMonths: Number(e.target.value) || 0 })} />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={form.trackSerial}
                onChange={(e) => setForm({ ...form, trackSerial: e.target.checked })}
              />
              Track IMEI / Serial Number on Sale
            </label>
            <ProductImageField
              existingPath={editing?.imagePath}
              dataUrl={form.imageDataUrl}
              onChange={(nextDataUrl) => setForm((prev) => ({ ...prev, imageDataUrl: nextDataUrl }))}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setProductModalOpen(false)}>Cancel</Button>
            <Button type="submit">{editing ? 'Save Changes' : 'Create Product'}</Button>
          </div>
        </form>
      </Modal>

      {/* StockAdjustModal */}
      <Modal
        open={Boolean(adjustTarget)}
        onClose={() => setAdjustTarget(null)}
        title={`Adjust Stock — ${adjustTarget?.name || ''}`}
      >
        {adjustTarget && (
          <div className="space-y-4">
            <p className="text-sm text-foreground-muted">
              Current Stock: <strong className="text-foreground tabular">{adjustTarget.stock} {adjustTarget.unit}</strong>
            </p>
            <Input
              label="Quantity Delta (+ add, - remove)"
              type="number"
              step="0.01"
              value={adjustDelta}
              onChange={(e) => setAdjustDelta(Number(e.target.value) || 0)}
            />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setAdjustTarget(null)}>Cancel</Button>
              <Button
                onClick={async () => {
                  try {
                    await update.mutateAsync({ id: adjustTarget.id, stockDelta: adjustDelta });
                    toast('Stock updated', 'success');
                    setAdjustTarget(null);
                  } catch (err) {
                    toast(describeApiError(err), 'error');
                  }
                }}
              >
                Apply Adjustment
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* BulkImportPanel */}
      <Modal open={importOpen} onClose={() => setImportOpen(false)} title="Bulk Import CSV / XLSX">
        <div className="space-y-4">
          <p className="text-sm text-foreground-muted">
            Upload a CSV or Excel file matching our column template. Existing barcodes are updated automatically.
          </p>
          <a href="/api/products/import/sample.csv" className="text-xs text-brand underline block">
            Download sample CSV template
          </a>
          <input
            type="file"
            accept=".csv,.xlsx,.xls"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleBulkImport(f);
            }}
          />
        </div>
      </Modal>

      {/* BarcodeLabelModal */}
      <Modal
        open={Boolean(labelTarget)}
        onClose={() => setLabelTarget(null)}
        title={`Barcode Label — ${labelTarget?.name || ''}`}
      >
        {labelTarget && (
          <div className="space-y-4 text-center">
            <div className="inline-block rounded-xl border border-border bg-white p-4 text-[#17251d]">
              <p className="text-xs font-bold">{labelTarget.name}</p>
              <img
                src={getBarcodeImageUrl(labelTarget.barcode)}
                alt={labelTarget.barcode}
                className="mx-auto my-2 max-h-24"
              />
              <p className="text-sm font-bold">{formatMoney(labelTarget.sellingPrice, sym)}</p>
            </div>
            <div className="flex justify-center gap-2">
              <a
                href={getBarcodeImageUrl(labelTarget.barcode)}
                download={`${labelTarget.barcode}.png`}
              >
                <Button variant="secondary">Download PNG</Button>
              </a>
              <Button onClick={() => window.print()}>
                <Printer className="h-4 w-4" /> Print Label
              </Button>
            </div>
          </div>
        )}
      </Modal>
      <ProductLookupModal
        open={lookupOpen}
        onClose={() => setLookupOpen(false)}
        symbol={sym}
        onSelectProduct={openEdit}
      />

      <BarcodeDownloadPanel
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        products={products}
      />
    </div>
  );
}
