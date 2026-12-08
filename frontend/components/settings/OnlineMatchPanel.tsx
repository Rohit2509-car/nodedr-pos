'use client';
import React, { useState } from 'react';
import { Link2 } from 'lucide-react';
import { api, describeApiError } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { useToast } from '@/components/ToastProvider';

export function OnlineMatchPanel() {
  const { toast } = useToast();
  const [provider, setProvider] = useState<'woocommerce' | 'shopify'>('woocommerce');
  const [skuList, setSkuList] = useState('TEA-100\nSCN-PRO');
  const [result, setResult] = useState<{
    matched: Array<{ external: { sku?: string }; localName: string; stock: number }>;
    unmatched: Array<{ sku?: string }>;
  } | null>(null);

  const runMatch = async () => {
    const items = skuList
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean)
      .map((sku) => ({ sku }));
    try {
      const res = await api<{
        matched: Array<{ external: { sku?: string }; localName: string; stock: number }>;
        unmatched: Array<{ sku?: string }>;
      }>(`/integrations/${provider}/match`, {
        method: 'POST',
        body: { items },
      });
      setResult(res);
      toast(`Matched ${res.matched.length} SKU(s)`, 'success');
    } catch (err) {
      toast(describeApiError(err), 'error');
    }
  };

  return (
    <div className="rounded-xl border border-border bg-surface-muted/40 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold flex items-center gap-1.5">
          <Link2 className="h-3.5 w-3.5 text-brand" />
          SKU Match Verification (Online Catalog → Local POS)
        </p>
        <select
          value={provider}
          onChange={(e) => setProvider(e.target.value as 'woocommerce' | 'shopify')}
          className="rounded-lg border border-border bg-surface px-2.5 py-1 text-xs"
        >
          <option value="woocommerce">WooCommerce</option>
          <option value="shopify">Shopify</option>
        </select>
      </div>
      <textarea
        rows={3}
        value={skuList}
        onChange={(e) => setSkuList(e.target.value)}
        placeholder="Paste external SKUs (one per line) to verify POS matches..."
        className="w-full rounded-lg border border-border bg-surface p-2.5 font-mono text-xs"
      />
      <div className="flex items-center justify-between gap-2">
        <Button type="button" size="sm" variant="secondary" onClick={runMatch}>
          Verify SKU Matches
        </Button>
        {result && (
          <div className="flex gap-2">
            <Badge tone="success">Matched: {result.matched.length}</Badge>
            <Badge tone={result.unmatched.length > 0 ? 'warning' : 'neutral'}>
              Unmatched: {result.unmatched.length}
            </Badge>
          </div>
        )}
      </div>
    </div>
  );
}
