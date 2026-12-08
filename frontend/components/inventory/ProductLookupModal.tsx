'use client';
import React, { useState } from 'react';
import { Search } from 'lucide-react';
import { lookupProductByCode } from '@/lib/productLookup';
import { formatMoney } from '@/lib/format';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import type { Product } from '@/lib/types';

export function ProductLookupModal({
  open,
  onClose,
  symbol = '₹',
  onSelectProduct,
}: {
  open: boolean;
  onClose: () => void;
  symbol?: string;
  onSelectProduct?: (product: Product) => void;
}) {
  const [code, setCode] = useState('');
  const [result, setResult] = useState<{ found: boolean; product: Product | null } | null>(null);

  const search = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    const res = await lookupProductByCode(code.trim()).catch(() => ({ found: false, product: null }));
    setResult(res);
  };

  return (
    <Modal open={open} onClose={onClose} title="Quick Barcode / SKU Lookup">
      <div className="space-y-4">
        <form onSubmit={search} className="flex gap-2">
          <div className="flex-1">
            <Input
              autoFocus
              placeholder="Scan or enter barcode / SKU..."
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </div>
          <Button type="submit">
            <Search className="h-4 w-4" />
            Lookup
          </Button>
        </form>

        {result && !result.found && (
          <p className="text-sm text-foreground-muted">No active product matches "{code}".</p>
        )}

        {result?.found && result.product && (
          <div className="rounded-xl border border-border bg-surface-muted p-4 space-y-2">
            <div className="flex items-start justify-between">
              <div>
                <p className="font-semibold">{result.product.name}</p>
                <p className="font-mono text-xs text-foreground-muted">
                  {result.product.barcode} {result.product.sku ? `• ${result.product.sku}` : ''}
                </p>
              </div>
              <Badge tone="brand">{result.product.stock} {result.product.unit}</Badge>
            </div>
            <div className="flex items-center justify-between pt-2">
              <span className="font-bold text-base tabular">
                {formatMoney(result.product.sellingPrice, symbol)}
              </span>
              {onSelectProduct && (
                <Button
                  size="sm"
                  onClick={() => {
                    onSelectProduct(result.product!);
                    onClose();
                  }}
                >
                  Edit Product
                </Button>
              )}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
