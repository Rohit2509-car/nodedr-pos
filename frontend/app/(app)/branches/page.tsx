'use client';
import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRightLeft, GitBranch, Plus } from 'lucide-react';
import { api, describeApiError } from '@/lib/api';
import { formatDateTime, formatMoney } from '@/lib/format';
import { queryKeys } from '@/lib/queryKeys';
import { useAuth } from '@/hooks/useAuth';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ToastProvider';

interface BranchRow {
  id: string;
  code: string;
  name: string;
  location: string;
  lastSeenAt?: string | null;
  stocks: Array<{ barcode: string; name: string; stock: number }>;
  days: Array<{ date: string; revenue: number; invoiceCount: number }>;
}

interface TransferRow {
  id: string;
  transferNumber: string;
  status: string;
  fromBranch: { name: string };
  toBranch: { name: string };
  items: Array<{ id: string; name: string; quantity: number }>;
}

export default function BranchesPage() {
  const { shop } = useAuth();
  const qc = useQueryClient();
  const { toast } = useToast();
  const sym = shop?.currencySymbol || '₹';

  const hubQuery = useQuery({
    queryKey: queryKeys.hubOverview,
    queryFn: () => api<{ branches: BranchRow[]; transfers: TransferRow[] }>('/hub/overview'),
  });

  const [branchOpen, setBranchOpen] = useState(false);
  const [branchForm, setBranchForm] = useState({ code: '', name: '', location: '' });
  const [newToken, setNewToken] = useState('');

  const [trOpen, setTrOpen] = useState(false);
  const [trForm, setTrForm] = useState({ fromBranchId: '', toBranchId: '', barcode: '', name: '', quantity: 1 });

  const branches = hubQuery.data?.branches || [];
  const transfers = hubQuery.data?.transfers || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Branches Hub</h1>
          <p className="text-sm text-foreground-muted">
            Consolidated multi-branch stock, daily branch revenue, and inter-branch stock transfers
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => setTrOpen(true)}>
            <ArrowRightLeft className="h-4 w-4" />
            Transfer Stock
          </Button>
          <Button onClick={() => { setNewToken(''); setBranchOpen(true); }}>
            <Plus className="h-4 w-4" />
            Register Branch
          </Button>
        </div>
      </div>

      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {branches.map((b) => {
          const latestDay = b.days[0];
          return (
            <Card key={b.id} className="space-y-3">
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <GitBranch className="h-4 w-4 text-brand" />
                    <span className="font-semibold">{b.name}</span>
                  </div>
                  <p className="text-xs text-foreground-muted font-mono">{b.code} • {b.location || 'Main'}</p>
                </div>
                <Badge tone={b.lastSeenAt ? 'success' : 'neutral'}>
                  {b.lastSeenAt ? `Synced ${formatDateTime(b.lastSeenAt)}` : 'Never synced'}
                </Badge>
              </div>
              <div className="rounded-xl bg-surface-muted p-3 flex justify-between text-xs">
                <div>
                  <p className="text-foreground-muted">Latest Revenue</p>
                  <p className="font-bold text-sm tabular">{formatMoney(latestDay?.revenue ?? 0, sym)}</p>
                </div>
                <div className="text-right">
                  <p className="text-foreground-muted">SKUs Tracked</p>
                  <p className="font-bold text-sm tabular">{b.stocks.length}</p>
                </div>
              </div>
            </Card>
          );
        })}
        {branches.length === 0 && (
          <Card className="col-span-full py-10 text-center text-sm text-foreground-muted">
            No branches registered yet.
          </Card>
        )}
      </div>

      <Card className="space-y-3">
        <h2 className="text-sm font-semibold">Inter-Branch Transfers</h2>
        <div className="divide-y divide-border-subtle">
          {transfers.map((tr) => (
            <div key={tr.id} className="py-2.5 flex items-center justify-between text-sm">
              <div>
                <span className="font-mono font-semibold">{tr.transferNumber}</span>{' '}
                <span className="text-foreground-muted">
                  {tr.fromBranch.name} → {tr.toBranch.name}
                </span>
              </div>
              <Badge tone="brand">{tr.status}</Badge>
            </div>
          ))}
          {transfers.length === 0 && (
            <p className="py-4 text-xs text-foreground-muted">No transfers recorded.</p>
          )}
        </div>
      </Card>

      <Modal open={branchOpen} onClose={() => setBranchOpen(false)} title="Register Sync Branch">
        {newToken ? (
          <div className="space-y-4">
            <p className="text-sm text-foreground-muted">
              Copy this sync token into the branch store Settings → Multi-Branch Sync:
            </p>
            <code className="block rounded-xl bg-surface-muted p-3 font-mono text-xs break-all">
              {newToken}
            </code>
            <Button onClick={() => setBranchOpen(false)}>Done</Button>
          </div>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                const res = await api<{ syncToken: string }>('/hub/branches', {
                  method: 'POST',
                  body: branchForm,
                });
                setNewToken(res.syncToken);
                qc.invalidateQueries({ queryKey: queryKeys.hubOverview });
                toast('Branch registered', 'success');
              } catch (err) {
                toast(describeApiError(err), 'error');
              }
            }}
            className="space-y-3"
          >
            <Input label="Branch Code" required value={branchForm.code} onChange={(e) => setBranchForm({ ...branchForm, code: e.target.value })} placeholder="BLR-01" />
            <Input label="Branch Name" required value={branchForm.name} onChange={(e) => setBranchForm({ ...branchForm, name: e.target.value })} />
            <Input label="Location" value={branchForm.location} onChange={(e) => setBranchForm({ ...branchForm, location: e.target.value })} />
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setBranchOpen(false)}>Cancel</Button>
              <Button type="submit">Register</Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal open={trOpen} onClose={() => setTrOpen(false)} title="Create Stock Transfer">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await api('/hub/transfers', {
                method: 'POST',
                body: {
                  fromBranchId: trForm.fromBranchId,
                  toBranchId: trForm.toBranchId,
                  items: [{ barcode: trForm.barcode, name: trForm.name || trForm.barcode, quantity: trForm.quantity }],
                },
              });
              qc.invalidateQueries({ queryKey: queryKeys.hubOverview });
              toast('Transfer dispatched', 'success');
              setTrOpen(false);
            } catch (err) {
              toast(describeApiError(err), 'error');
            }
          }}
          className="space-y-3"
        >
          <select
            required
            value={trForm.fromBranchId}
            onChange={(e) => setTrForm({ ...trForm, fromBranchId: e.target.value })}
            className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
          >
            <option value="">From branch...</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
          <select
            required
            value={trForm.toBranchId}
            onChange={(e) => setTrForm({ ...trForm, toBranchId: e.target.value })}
            className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
          >
            <option value="">To branch...</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
          <Input label="Barcode" required value={trForm.barcode} onChange={(e) => setTrForm({ ...trForm, barcode: e.target.value })} />
          <Input label="Quantity" type="number" min={1} value={trForm.quantity} onChange={(e) => setTrForm({ ...trForm, quantity: Number(e.target.value) || 1 })} />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setTrOpen(false)}>Cancel</Button>
            <Button type="submit">Dispatch Transfer</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
