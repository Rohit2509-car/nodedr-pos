'use client';
import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Search, ShieldCheck } from 'lucide-react';
import { api, describeApiError } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { queryKeys } from '@/lib/queryKeys';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ToastProvider';

interface SerialUnitRow {
  id: string;
  serial: string;
  status: string;
  soldAt: string;
  warrantyMonths: number;
  warrantyExpiresAt?: string | null;
  product: { name: string; barcode: string };
  customer?: { name: string; phone: string } | null;
  invoice?: { invoiceNumber: string } | null;
  events: Array<{ id: string; type: string; notes: string; createdBy: string; createdAt: string }>;
}

export default function WarrantyPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search, 200);
  const [claimTarget, setClaimTarget] = useState<SerialUnitRow | null>(null);
  const [notes, setNotes] = useState('');

  const query = useQuery({
    queryKey: queryKeys.warranty(debounced),
    queryFn: () => api<{ units: SerialUnitRow[] }>(`/warranty?q=${encodeURIComponent(debounced)}`),
  });

  const units = query.data?.units || [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Warranty & Serial Lookup</h1>
        <p className="text-sm text-foreground-muted">
          Track IMEI / serial units, warranty expiry dates, and service claims
        </p>
      </div>

      <Card className="space-y-4">
        <div className="relative max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-foreground-muted" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by IMEI / serial, product name, or phone..."
            className="w-full rounded-xl border border-border bg-surface-muted pl-10 pr-4 py-2 text-sm focus:border-brand focus:outline-none"
          />
        </div>

        <div className="space-y-3">
          {units.map((u) => {
            const active = u.warrantyExpiresAt ? new Date(u.warrantyExpiresAt) >= new Date() : false;
            return (
              <div key={u.id} className="rounded-xl border border-border p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-bold">{u.serial}</span>
                    <Badge tone={u.status === 'SOLD' ? 'brand' : 'warning'}>{u.status}</Badge>
                    <Badge tone={active ? 'success' : 'neutral'}>
                      {active ? `Warranty until ${formatDate(u.warrantyExpiresAt)}` : 'Out of Warranty'}
                    </Badge>
                  </div>
                  <p className="text-sm font-medium">{u.product.name}</p>
                  <p className="text-xs text-foreground-muted">
                    Invoice: {u.invoice?.invoiceNumber || '-'} • Customer: {u.customer?.name || 'Walk-in'}
                  </p>
                </div>
                <Button size="sm" variant="secondary" onClick={() => setClaimTarget(u)}>
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Log Claim / Note
                </Button>
              </div>
            );
          })}
          {units.length === 0 && (
            <p className="py-10 text-center text-sm text-foreground-muted">
              No serial-tracked units sold yet.
            </p>
          )}
        </div>
      </Card>

      <Modal
        open={Boolean(claimTarget)}
        onClose={() => setClaimTarget(null)}
        title={`Warranty Claim — ${claimTarget?.serial || ''}`}
      >
        {claimTarget && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api(`/warranty/${encodeURIComponent(claimTarget.serial)}/claim`, {
                  method: 'POST',
                  body: { type: 'CLAIM', notes },
                });
                toast('Warranty event recorded', 'success');
                setNotes('');
                setClaimTarget(null);
                qc.invalidateQueries({ queryKey: ['warranty'] });
              } catch (err) {
                toast(describeApiError(err), 'error');
              }
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5 max-h-40 overflow-y-auto">
              {claimTarget.events.map((ev) => (
                <div key={ev.id} className="rounded-lg bg-surface-muted p-2 text-xs">
                  <span className="font-semibold">{ev.type}</span> • {ev.notes} ({formatDate(ev.createdAt)})
                </div>
              ))}
            </div>
            <Input
              label="Claim / Service Notes"
              required
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Describe issue or RMA action..."
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setClaimTarget(null)}>Cancel</Button>
              <Button type="submit">Record Claim</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
