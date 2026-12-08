'use client';
import React, { useState } from 'react';
import { CreditCard, ExternalLink, Plus, Search, Wallet } from 'lucide-react';
import { api, describeApiError } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { useAuth } from '@/hooks/useAuth';
import { useCustomerMutations, useCustomers, useDueSummary } from '@/hooks/useCustomers';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ToastProvider';
import type { Customer } from '@/lib/types';

export default function CustomersPage() {
  const { shop } = useAuth();
  const { toast } = useToast();
  const sym = shop?.currencySymbol || '₹';

  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search, 200);
  const customersQuery = useCustomers(debounced);
  const dueSummary = useDueSummary();
  const { create, settleDue } = useCustomerMutations();

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ name: '', phone: '', email: '', gstin: '', cardUid: '' });

  const [settleTarget, setSettleTarget] = useState<Customer | null>(null);
  const [settleAmount, setSettleAmount] = useState(0);
  const [settleMethod, setSettleMethod] = useState('CASH');

  const [cardTarget, setCardTarget] = useState<Customer | null>(null);
  const [cardUidInput, setCardUidInput] = useState('');

  const customers = customersQuery.data?.customers || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Customers</h1>
          <p className="text-sm text-foreground-muted">
            Directory, loyalty points, store credit, NFC cards, and udhaar settlement
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" />
          Add Customer
        </Button>
      </div>

      <div className="grid sm:grid-cols-3 gap-4">
        <Card>
          <p className="text-xs text-foreground-muted">Total Customers</p>
          <p className="num-xl mt-1">{dueSummary.data?.totalCustomers ?? 0}</p>
        </Card>
        <Card>
          <p className="text-xs text-foreground-muted">Outstanding Udhaar</p>
          <p className="num-xl mt-1 text-warning">{formatMoney(dueSummary.data?.totalDue ?? 0, sym)}</p>
        </Card>
        <Card>
          <p className="text-xs text-foreground-muted">Store Credit Held</p>
          <p className="num-xl mt-1 text-brand">{formatMoney(dueSummary.data?.totalCredit ?? 0, sym)}</p>
        </Card>
      </div>

      <Card className="space-y-4">
        <div className="relative max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-foreground-muted" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, phone, email, or card UID..."
            className="w-full rounded-xl border border-border bg-surface-muted pl-10 pr-4 py-2 text-sm focus:border-brand focus:outline-none"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-foreground-muted">
                <th className="py-2.5 pr-4">Customer</th>
                <th className="py-2.5 pr-4">Loyalty</th>
                <th className="py-2.5 pr-4">Total Spent</th>
                <th className="py-2.5 pr-4">Credit</th>
                <th className="py-2.5 pr-4">Due</th>
                <th className="py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {customers.map((c) => (
                <tr key={c.id} className="hover:bg-surface-muted/50">
                  <td className="py-3 pr-4">
                    <p className="font-semibold">{c.name}</p>
                    <p className="text-xs text-foreground-muted font-mono">{c.phone}</p>
                  </td>
                  <td className="py-3 pr-4 tabular">{c.loyaltyPoints} pts</td>
                  <td className="py-3 pr-4 tabular">{formatMoney(c.totalSpent, sym)}</td>
                  <td className="py-3 pr-4 tabular text-brand">{formatMoney(c.creditBalance, sym)}</td>
                  <td className="py-3 pr-4">
                    {c.totalDue > 0 ? (
                      <Badge tone="warning">{formatMoney(c.totalDue, sym)}</Badge>
                    ) : (
                      <Badge tone="success">Settled</Badge>
                    )}
                  </td>
                  <td className="py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      {c.totalDue > 0 && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setSettleTarget(c);
                            setSettleAmount(c.totalDue);
                          }}
                        >
                          <Wallet className="h-3.5 w-3.5" />
                          Settle Due
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setCardTarget(c);
                          setCardUidInput(c.cardUid || '');
                        }}
                        title="Bind NFC Card UID"
                      >
                        <CreditCard className="h-3.5 w-3.5" />
                      </Button>
                      <a href={`/me/${c.portalToken}`} target="_blank" rel="noreferrer">
                        <Button size="sm" variant="ghost" title="Open Customer Portal">
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Button>
                      </a>
                    </div>
                  </td>
                </tr>
              ))}
              {customers.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-foreground-muted">
                    No customers yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Add Customer">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await create.mutateAsync(form);
              toast('Customer created', 'success');
              setCreateOpen(false);
              setForm({ name: '', phone: '', email: '', gstin: '', cardUid: '' });
            } catch (err) {
              toast(describeApiError(err), 'error');
            }
          }}
          className="space-y-3"
        >
          <Input label="Name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <Input label="Phone" required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          <Input label="Email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <Input label="GSTIN (Optional)" value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value })} />
          <Input label="NFC Card UID (Optional)" value={form.cardUid} onChange={(e) => setForm({ ...form, cardUid: e.target.value })} />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit">Save Customer</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(settleTarget)}
        onClose={() => setSettleTarget(null)}
        title={`Settle Due — ${settleTarget?.name || ''}`}
      >
        {settleTarget && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await settleDue.mutateAsync({
                  id: settleTarget.id,
                  amount: settleAmount,
                  method: settleMethod,
                });
                toast('Due payment recorded', 'success');
                setSettleTarget(null);
              } catch (err) {
                toast(describeApiError(err), 'error');
              }
            }}
            className="space-y-4"
          >
            <Input
              label="Amount Received"
              type="number"
              step="0.01"
              max={settleTarget.totalDue}
              value={settleAmount}
              onChange={(e) => setSettleAmount(Number(e.target.value) || 0)}
            />
            <div className="space-y-1">
              <label className="block text-xs font-medium text-foreground-muted">Method</label>
              <select
                value={settleMethod}
                onChange={(e) => setSettleMethod(e.target.value)}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
              >
                <option value="CASH">Cash</option>
                <option value="UPI">UPI</option>
                <option value="CARD">Card</option>
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setSettleTarget(null)}>Cancel</Button>
              <Button type="submit">Record Payment</Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal
        open={Boolean(cardTarget)}
        onClose={() => setCardTarget(null)}
        title={`Bind NFC Card — ${cardTarget?.name || ''}`}
      >
        {cardTarget && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api(`/customers/${cardTarget.id}/card`, {
                  method: 'PUT',
                  body: { cardUid: cardUidInput.trim() || null },
                });
                toast('Card UID updated', 'success');
                setCardTarget(null);
                customersQuery.refetch();
              } catch (err) {
                toast(describeApiError(err), 'error');
              }
            }}
            className="space-y-4"
          >
            <Input
              label="Card UID"
              value={cardUidInput}
              onChange={(e) => setCardUidInput(e.target.value)}
              placeholder="Scan or enter card UID"
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setCardTarget(null)}>Cancel</Button>
              <Button type="submit">Save Card UID</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
