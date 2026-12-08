'use client';
import React, { useState } from 'react';
import { Printer } from 'lucide-react';
import { api, describeApiError } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { printHtmlInHiddenIframe } from '@/lib/print';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ToastProvider';
import type { Product } from '@/lib/types';

export function BarcodeDownloadPanel({
  open,
  onClose,
  products,
}: {
  open: boolean;
  onClose: () => void;
  products: Product[];
}) {
  const { toast } = useToast();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [copies, setCopies] = useState(1);

  const toggle = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const generateAndPrint = async () => {
    if (selectedIds.length === 0) {
      toast('Select at least one product', 'error');
      return;
    }
    try {
      const res = await api<{
        labels: Array<{
          name: string;
          barcode: string;
          sellingPrice: number;
          currencySymbol: string;
          barcodeDataUrl: string;
        }>;
      }>('/print/label', {
        method: 'POST',
        body: { productIds: selectedIds, copies },
      });

      const cards = res.labels
        .map(
          (l) =>
            `<div style="display:inline-block;width:180px;border:1px solid #ccc;padding:8px;margin:6px;text-align:center;font-family:sans-serif;font-size:11px;">
              <div style="font-weight:bold;margin-bottom:4px;">${l.name}</div>
              <img src="${l.barcodeDataUrl}" style="max-width:150px;height:44px;" />
              <div style="font-weight:bold;margin-top:4px;">${formatMoney(l.sellingPrice, l.currencySymbol)}</div>
            </div>`
        )
        .join('');
      printHtmlInHiddenIframe(`<!doctype html><html><body>${cards}</body></html>`);
      onClose();
    } catch (err) {
      toast(describeApiError(err), 'error');
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Batch Barcode Label Sheet" maxWidth="max-w-xl">
      <div className="space-y-4">
        <div className="flex items-end justify-between gap-3">
          <div className="w-32">
            <Input
              label="Copies Each"
              type="number"
              min={1}
              max={50}
              value={copies}
              onChange={(e) => setCopies(Math.max(1, Number(e.target.value) || 1))}
            />
          </div>
          <Button variant="secondary" size="sm" onClick={() => setSelectedIds(products.map((p) => p.id))}>
            Select All ({products.length})
          </Button>
        </div>

        <div className="max-h-60 overflow-y-auto divide-y divide-border-subtle border border-border rounded-xl p-2">
          {products.map((p) => (
            <label key={p.id} className="flex items-center justify-between py-2 px-2 text-sm cursor-pointer hover:bg-surface-muted rounded-lg">
              <span className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={selectedIds.includes(p.id)}
                  onChange={() => toggle(p.id)}
                />
                <span>{p.name}</span>
              </span>
              <span className="font-mono text-xs text-foreground-muted">{p.barcode}</span>
            </label>
          ))}
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={generateAndPrint}>
            <Printer className="h-4 w-4" />
            Print Label Sheet
          </Button>
        </div>
      </div>
    </Modal>
  );
}
